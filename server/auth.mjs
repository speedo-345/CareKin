import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { isProductionEnv, newId, normalizeEmail, sha256 } from './db.mjs';

const SESSION_COOKIE = 'fp_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function isDevAuthBypassAllowed(env = process.env) {
  if (isProductionEnv(env)) return false;
  return env.DEV_AUTH_BYPASS === 'true';
}

export function hashPassword(password) {
  const clean = String(password || '');
  if (clean.length < 8) {
    throw new Error('Password must be at least 8 characters long.');
  }
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(clean, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string' || !storedHash.includes(':')) {
    return false;
  }
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = scryptSync(String(password || ''), salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

export function parseCookies(req) {
  const header = req.headers?.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function buildSessionCookie(token, maxAgeSec, req, env) {
  const isHttps = isProductionEnv(env) || req.headers?.['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    clinicId: user.clinicId || ''
  };
}

function sanitizeGrant(grant) {
  if (!grant) return null;
  return {
    id: grant.id,
    patientId: grant.patientId,
    doctorEmail: grant.doctorEmail,
    doctorName: grant.doctorName,
    clinicId: grant.clinicId || '',
    status: grant.status,
    createdAt: grant.createdAt,
    expiresAt: grant.expiresAt,
    acceptedAt: grant.acceptedAt || null,
    revokedAt: grant.revokedAt || null
  };
}

async function readJsonBody(req, maxBytes = 512 * 1024) {
  let total = 0;
  const chunks = [];
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw Object.assign(new Error('Request body too large.'), { statusCode: 413 });
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw Object.assign(new Error('Invalid JSON payload.'), { statusCode: 400 });
  }
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders
  });
  res.end(body);
}

async function issueSession(store, user, req, env) {
  const rawToken = randomBytes(32).toString('base64url');
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  await store.sessions.insertOne({
    id: newId('sess'),
    tokenHash: sha256(rawToken),
    userId: user.id,
    role: user.role,
    createdAt: now,
    expiresAt,
    expiresAtDate: new Date(expiresAt)
  });
  return {
    token: rawToken,
    cookie: buildSessionCookie(rawToken, Math.floor(SESSION_TTL_MS / 1000), req, env)
  };
}

export async function resolveSessionUser(store, req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  if (!token) return null;
  const sess = await store.sessions.findOne({ tokenHash: sha256(token) });
  if (!sess || sess.expiresAt <= Date.now()) return null;
  const user = await store.users.findOne({ id: sess.userId });
  if (!user) return null;
  return { session: sess, user };
}

function normalizeMedications(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((m) => ({
      id: String(m?.id || newId('med')).trim(),
      name: String(m?.name || '').trim(),
      dosage: String(m?.dosage || '').trim(),
      schedule: String(m?.schedule || '').trim(),
      notes: String(m?.notes || '').trim()
    }))
    .filter((m) => m.name);
}

async function ensureCaregiverPatient(store, caregiverUser) {
  let patient = await store.patients.findOne({ caregiverUserId: caregiverUser.id });
  if (!patient) {
    patient = {
      id: newId('patient'),
      caregiverUserId: caregiverUser.id,
      profile: {
        preferredName: '',
        locale: 'en',
        hearingSupport: 'standard',
        visionSupport: 'standard',
        promptingLevel: 'gentle_cues',
        startingLevel: 'easy_familiar',
        medicalHistory: '',
        allergies: '',
        caregiverNotes: '',
        medications: []
      },
      assignedTasks: [],
      summaries: [],
      routines: [],
      schedule: { enabled: false, localTime: '17:00', routineId: 'zz-next-step' },
      updatedAt: Date.now()
    };
    await store.patients.insertOne(patient);
  }
  return patient;
}

export async function handleApiRequest(req, res, { store, env = process.env } = {}) {
  const url = new URL(req.url || '/', 'http://localhost');
  const path = url.pathname;
  const method = (req.method || 'GET').toUpperCase();

  if (!store || (!store.connected && isProductionEnv(env))) {
    return sendJson(res, 503, {
      error: 'Database is not connected. Set MONGODB_URI in production.',
      database: { configured: Boolean(store?.configured), connected: false, mode: store?.mode || 'unconfigured' }
    });
  }

  try {
    if (path === '/api/health' && method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        database: {
          mode: store.mode,
          configured: Boolean(store.configured),
          connected: Boolean(store.connected),
          dbName: store.dbName || null
        },
        devBypassAllowed: isDevAuthBypassAllowed(env)
      });
    }

    if (path === '/api/auth/session' && method === 'GET') {
      const resolved = await resolveSessionUser(store, req);
      return sendJson(res, 200, {
        authenticated: Boolean(resolved),
        user: sanitizeUser(resolved?.user),
        devBypassAllowed: isDevAuthBypassAllowed(env),
        database: {
          mode: store.mode,
          configured: Boolean(store.configured),
          connected: Boolean(store.connected)
        }
      });
    }

    if (path === '/api/auth/register-caregiver' && method === 'POST') {
      const body = await readJsonBody(req);
      const email = normalizeEmail(body.email);
      const name = String(body.name || '').trim();
      if (!email || !email.includes('@')) return sendJson(res, 400, { error: 'Enter a valid caregiver email address.' });
      if (!name) return sendJson(res, 400, { error: 'Enter the caregiver name.' });
      const existing = await store.users.findOne({ email });
      if (existing) return sendJson(res, 409, { error: 'An account with this email already exists. Please sign in.' });

      let passwordHash;
      try {
        passwordHash = hashPassword(body.password);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
      const user = {
        id: newId('cg'),
        email,
        name,
        role: 'caregiver',
        passwordHash,
        createdAt: Date.now()
      };
      await store.users.insertOne(user);
      const patient = await ensureCaregiverPatient(store, user);
      const sess = await issueSession(store, user, req, env);
      return sendJson(
        res,
        201,
        { user: sanitizeUser(user), patientId: patient.id },
        { 'Set-Cookie': sess.cookie }
      );
    }

    if (path === '/api/auth/login' && method === 'POST') {
      const body = await readJsonBody(req);
      const email = normalizeEmail(body.email);
      const user = await store.users.findOne({ email });
      if (!user || !verifyPassword(body.password, user.passwordHash)) {
        return sendJson(res, 401, { error: 'Invalid email or password.' });
      }
      const sess = await issueSession(store, user, req, env);
      return sendJson(res, 200, { user: sanitizeUser(user) }, { 'Set-Cookie': sess.cookie });
    }

    if (path === '/api/auth/logout' && method === 'POST') {
      const cookies = parseCookies(req);
      const token = cookies[SESSION_COOKIE];
      if (token) {
        await store.sessions.deleteMany({ tokenHash: sha256(token) });
      }
      return sendJson(
        res,
        200,
        { ok: true },
        { 'Set-Cookie': buildSessionCookie('', 0, req, env) }
      );
    }

    if (path === '/api/auth/dev-bypass' && method === 'POST') {
      if (!isDevAuthBypassAllowed(env)) {
        return sendJson(res, 403, { error: 'Development auth bypass is disabled.' });
      }
      const body = await readJsonBody(req);
      const role = body.role === 'doctor' ? 'doctor' : 'caregiver';
      const email = role === 'doctor' ? 'dev-doctor@local.test' : 'dev-caregiver@local.test';
      let user = await store.users.findOne({ email });
      if (!user) {
        user = {
          id: newId(role === 'doctor' ? 'doc' : 'cg'),
          email,
          name: role === 'doctor' ? 'Dev Clinician' : 'Dev Caregiver',
          role,
          passwordHash: hashPassword('DevBypassOnly!123'),
          createdAt: Date.now()
        };
        await store.users.insertOne(user);
      }
      if (role === 'caregiver') {
        await ensureCaregiverPatient(store, user);
      }
      const sess = await issueSession(store, user, req, env);
      return sendJson(res, 200, { user: sanitizeUser(user), bypass: true }, { 'Set-Cookie': sess.cookie });
    }

    if (path === '/api/auth/accept-doctor-invite' && method === 'POST') {
      const body = await readJsonBody(req);
      const email = normalizeEmail(body.email);
      const inviteCode = String(body.inviteCode || '').trim().toUpperCase();
      const name = String(body.name || '').trim();
      if (!email || !inviteCode) {
        return sendJson(res, 400, { error: 'Doctor email and one-time invite code are required.' });
      }

      const grant = await store.doctorGrants.findOne({ inviteCodeHash: sha256(inviteCode) });
      if (!grant || grant.status !== 'pending' || grant.expiresAt <= Date.now()) {
        return sendJson(res, 403, { error: 'Invite code is invalid, already used, revoked, or expired.' });
      }
      if (grant.doctorEmail !== email) {
        return sendJson(res, 403, {
          error: 'This invite belongs to a different authorized doctor email address.'
        });
      }

      let doctor = await store.users.findOne({ email });
      if (doctor) {
        if (doctor.role !== 'doctor') {
          return sendJson(res, 403, { error: 'This email is registered under a non-doctor role.' });
        }
        if (!verifyPassword(body.password, doctor.passwordHash)) {
          return sendJson(res, 401, { error: 'Enter your existing doctor account password to accept this patient invite.' });
        }
      } else {
        let passwordHash;
        try {
          passwordHash = hashPassword(body.password);
        } catch (err) {
          return sendJson(res, 400, { error: err.message });
        }
        doctor = {
          id: newId('doc'),
          email,
          name: name || grant.doctorName || email,
          role: 'doctor',
          clinicId: grant.clinicId || '',
          passwordHash,
          createdAt: Date.now()
        };
        await store.users.insertOne(doctor);
      }

      await store.doctorGrants.updateOne(
        { id: grant.id },
        {
          status: 'active',
          doctorUserId: doctor.id,
          inviteCodeHash: null,
          acceptedAt: Date.now()
        }
      );
      await store.auditLogs.insertOne({
        id: newId('audit'),
        patientId: grant.patientId,
        actorEmail: doctor.email,
        actorRole: 'doctor',
        action: 'ACCEPT_INVITE',
        at: Date.now()
      });

      const sess = await issueSession(store, doctor, req, env);
      return sendJson(
        res,
        200,
        { user: sanitizeUser(doctor), patientId: grant.patientId },
        { 'Set-Cookie': sess.cookie }
      );
    }

    // --- Authenticated routes below ---
    const resolved = await resolveSessionUser(store, req);
    if (!resolved) {
      return sendJson(res, 401, { error: 'Authentication required.' });
    }
    const { user } = resolved;

    if (path === '/api/patient/state' && method === 'GET') {
      if (user.role !== 'caregiver') return sendJson(res, 403, { error: 'Caregiver access required.' });
      const patient = await ensureCaregiverPatient(store, user);
      const [grants, notes, auditLogs] = await Promise.all([
        store.doctorGrants.findMany({ patientId: patient.id }, { sortBy: 'createdAt', sortDir: -1 }),
        store.clinicalNotes.findMany({ patientId: patient.id }, { sortBy: 'createdAt', sortDir: -1 }),
        store.auditLogs.findMany({ patientId: patient.id }, { sortBy: 'at', sortDir: -1, limit: 30 })
      ]);
      return sendJson(res, 200, {
        patient,
        doctorGrants: grants.map(sanitizeGrant),
        clinicalNotes: notes,
        auditLogs
      });
    }

    if (path === '/api/patient/sync' && method === 'POST') {
      if (user.role !== 'caregiver') return sendJson(res, 403, { error: 'Caregiver access required.' });
      const body = await readJsonBody(req);
      const patient = await ensureCaregiverPatient(store, user);
      const nextProfile = body.profile && typeof body.profile === 'object'
        ? {
            ...patient.profile,
            preferredName: String(body.profile.preferredName || patient.profile.preferredName || '').trim(),
            locale: String(body.profile.locale || 'en'),
            hearingSupport: String(body.profile.hearingSupport || 'standard'),
            visionSupport: String(body.profile.visionSupport || 'standard'),
            promptingLevel: String(body.profile.promptingLevel || 'gentle_cues'),
            startingLevel: String(body.profile.startingLevel || 'easy_familiar'),
            medicalHistory: String(body.profile.medicalHistory || '').trim(),
            allergies: String(body.profile.allergies || '').trim(),
            caregiverNotes: String(body.profile.caregiverNotes || '').trim(),
            medications: normalizeMedications(body.profile.medications ?? patient.profile.medications)
          }
        : patient.profile;
      const patch = {
        profile: nextProfile,
        assignedTasks: Array.isArray(body.assignedTasks) ? body.assignedTasks : patient.assignedTasks,
        summaries: Array.isArray(body.summaries) ? body.summaries : patient.summaries,
        schedule: body.schedule && typeof body.schedule === 'object' ? body.schedule : patient.schedule,
        updatedAt: Date.now()
      };
      await store.patients.updateOne({ id: patient.id }, patch);
      return sendJson(res, 200, { ok: true, patient: { ...patient, ...patch } });
    }

    if (path === '/api/doctor-grants' && method === 'POST') {
      if (user.role !== 'caregiver') return sendJson(res, 403, { error: 'Caregiver access required.' });
      const body = await readJsonBody(req);
      const doctorEmail = normalizeEmail(body.doctorEmail);
      const doctorName = String(body.doctorName || '').trim();
      const clinicId = String(body.clinicId || '').trim();
      if (!doctorEmail || !doctorEmail.includes('@')) {
        return sendJson(res, 400, { error: 'Enter a valid doctor email address to authorize.' });
      }
      if (!doctorName) {
        return sendJson(res, 400, { error: 'Enter the doctor’s name.' });
      }
      const patient = await ensureCaregiverPatient(store, user);
      const rawCode = `FP-${randomBytes(3).toString('hex').toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`;
      const existing = await store.doctorGrants.findOne({ patientId: patient.id, doctorEmail });
      const now = Date.now();
      const grantDoc = {
        id: existing?.id || newId('grant'),
        patientId: patient.id,
        doctorEmail,
        doctorName,
        clinicId,
        status: 'pending',
        inviteCodeHash: sha256(rawCode),
        createdBy: user.id,
        createdAt: existing?.createdAt || now,
        expiresAt: now + INVITE_TTL_MS,
        acceptedAt: null,
        revokedAt: null
      };
      await store.doctorGrants.upsertOne({ patientId: patient.id, doctorEmail }, grantDoc);
      await store.auditLogs.insertOne({
        id: newId('audit'),
        patientId: patient.id,
        actorEmail: user.email,
        actorRole: 'caregiver',
        action: `AUTHORIZE_DOCTOR:${doctorEmail}`,
        at: now
      });
      return sendJson(res, 201, {
        grant: sanitizeGrant(grantDoc),
        inviteCode: rawCode,
        doctorPortalUrl: `/doctor.html?invite=${encodeURIComponent(rawCode)}&email=${encodeURIComponent(doctorEmail)}`
      });
    }

    if (path.startsWith('/api/doctor-grants/') && method === 'DELETE') {
      if (user.role !== 'caregiver') return sendJson(res, 403, { error: 'Caregiver access required.' });
      const grantId = decodeURIComponent(path.slice('/api/doctor-grants/'.length));
      const patient = await ensureCaregiverPatient(store, user);
      const grant = await store.doctorGrants.findOne({ id: grantId, patientId: patient.id });
      if (!grant) return sendJson(res, 404, { error: 'Doctor authorization not found.' });
      const now = Date.now();
      await store.doctorGrants.updateOne(
        { id: grant.id },
        { status: 'revoked', inviteCodeHash: null, revokedAt: now }
      );
      await store.auditLogs.insertOne({
        id: newId('audit'),
        patientId: patient.id,
        actorEmail: user.email,
        actorRole: 'caregiver',
        action: `REVOKE_DOCTOR:${grant.doctorEmail}`,
        at: now
      });
      return sendJson(res, 200, { ok: true });
    }

    if (path === '/api/doctor/patients' && method === 'GET') {
      if (user.role !== 'doctor') return sendJson(res, 403, { error: 'Doctor login required.' });
      const grants = await store.doctorGrants.findMany({ doctorEmail: user.email, status: 'active' });
      const patients = [];
      for (const g of grants) {
        const p = await store.patients.findOne({ id: g.patientId });
        if (p) {
          patients.push({
            id: p.id,
            preferredName: p.profile?.preferredName || 'Unnamed patient',
            updatedAt: p.updatedAt,
            grantAcceptedAt: g.acceptedAt
          });
        }
      }
      return sendJson(res, 200, { patients });
    }

    if (path.startsWith('/api/doctor/patients/') && method === 'GET') {
      if (user.role !== 'doctor') return sendJson(res, 403, { error: 'Doctor login required.' });
      const patientId = decodeURIComponent(path.slice('/api/doctor/patients/'.length));
      const grant = await store.doctorGrants.findOne({
        patientId,
        doctorEmail: user.email,
        status: 'active'
      });
      if (!grant) {
        return sendJson(res, 403, { error: 'You are not authorized to view this patient record.' });
      }
      const patient = await store.patients.findOne({ id: patientId });
      if (!patient) return sendJson(res, 404, { error: 'Patient not found.' });
      const clinicalNotes = await store.clinicalNotes.findMany({ patientId }, { sortBy: 'createdAt', sortDir: -1 });
      await store.auditLogs.insertOne({
        id: newId('audit'),
        patientId,
        actorEmail: user.email,
        actorRole: 'doctor',
        action: 'VIEW_PATIENT_RECORD',
        at: Date.now()
      });
      return sendJson(res, 200, { patient, clinicalNotes, grant: sanitizeGrant(grant) });
    }

    if (path.startsWith('/api/doctor/patients/') && path.endsWith('/notes') && method === 'POST') {
      if (user.role !== 'doctor') return sendJson(res, 403, { error: 'Doctor login required.' });
      const patientId = decodeURIComponent(path.slice('/api/doctor/patients/'.length, -'/notes'.length));
      const grant = await store.doctorGrants.findOne({
        patientId,
        doctorEmail: user.email,
        status: 'active'
      });
      if (!grant) {
        return sendJson(res, 403, { error: 'You are not authorized to write notes for this patient.' });
      }
      const body = await readJsonBody(req);
      const text = String(body.text || '').trim();
      if (!text) return sendJson(res, 400, { error: 'Follow-up note text is required.' });
      const note = {
        id: newId('note'),
        patientId,
        date: String(body.date || new Date().toISOString().slice(0, 10)).trim(),
        category: String(body.category || 'Hospital follow-up').trim(),
        authorUserId: user.id,
        authorEmail: user.email,
        authorName: user.name || grant.doctorName,
        clinicianAuthored: true,
        text,
        createdAt: Date.now()
      };
      await store.clinicalNotes.insertOne(note);
      await store.auditLogs.insertOne({
        id: newId('audit'),
        patientId,
        actorEmail: user.email,
        actorRole: 'doctor',
        action: 'ADD_CLINICAL_NOTE',
        at: Date.now()
      });
      return sendJson(res, 201, { note });
    }

    return sendJson(res, 404, { error: `Unknown API route: ${method} ${path}` });
  } catch (error) {
    return sendJson(res, error.statusCode || 500, { error: error.message || 'Server error.' });
  }
}
