import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createMemoryStore } from '../server/db.mjs';
import { handleApiRequest, isDevAuthBypassAllowed } from '../server/auth.mjs';

async function withApiServer(store, env, fn) {
  const server = createServer((req, res) => handleApiRequest(req, res, { store, env }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    await fn(base);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function reqJson(url, { method = 'GET', body, cookie } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  const setCookie = res.headers.get('set-cookie');
  return { status: res.status, data, setCookie: setCookie ? setCookie.split(';')[0] : null };
}

describe('Auth, dev bypass guard, patient medical sync, and specific-doctor authorization', () => {
  test('dev-only auth bypass defaults off and cannot activate in production', async () => {
    assert.equal(isDevAuthBypassAllowed({}), false);
    assert.equal(isDevAuthBypassAllowed({ NODE_ENV: 'development' }), false);
    assert.equal(isDevAuthBypassAllowed({ NODE_ENV: 'development', DEV_AUTH_BYPASS: 'true' }), true);
    assert.equal(isDevAuthBypassAllowed({ NODE_ENV: 'production', DEV_AUTH_BYPASS: 'true' }), false);
    assert.equal(isDevAuthBypassAllowed({ VERCEL_ENV: 'production', DEV_AUTH_BYPASS: 'true' }), false);

    const store = createMemoryStore();
    await withApiServer(store, { NODE_ENV: 'production', DEV_AUTH_BYPASS: 'true' }, async (base) => {
      const r = await reqJson(`${base}/api/auth/dev-bypass`, { method: 'POST', body: { role: 'caregiver' } });
      assert.equal(r.status, 503, 'Production without connected MongoDB must fail closed');
    });

    const connectedMockStore = { ...createMemoryStore(), connected: true, configured: true, mode: 'mongodb-atlas' };
    await withApiServer(connectedMockStore, { NODE_ENV: 'production', DEV_AUTH_BYPASS: 'true' }, async (base) => {
      const r = await reqJson(`${base}/api/auth/dev-bypass`, { method: 'POST', body: { role: 'caregiver' } });
      assert.equal(r.status, 403, 'Dev bypass cannot activate in production even when DB is connected');
    });

    await withApiServer(store, { NODE_ENV: 'development', DEV_AUTH_BYPASS: 'true' }, async (base) => {
      const r = await reqJson(`${base}/api/auth/dev-bypass`, { method: 'POST', body: { role: 'caregiver' } });
      assert.equal(r.status, 200);
      assert.equal(r.data.bypass, true);
      assert.ok(r.setCookie);
      const stateRes = await reqJson(`${base}/api/patient/state`, { cookie: r.setCookie });
      assert.equal(stateRes.status, 200);
    });
  });

  test('normal sign-in, sign-out, protected routes, patient history/meds, and strict per-doctor invite access', async () => {
    const store = createMemoryStore();
    await withApiServer(store, { NODE_ENV: 'development', DEV_AUTH_BYPASS: 'false' }, async (base) => {
      // Unauthenticated protected routes reject
      assert.equal((await reqJson(`${base}/api/patient/state`)).status, 401);
      assert.equal((await reqJson(`${base}/api/doctor/patients`)).status, 401);

      // Caregiver registers & signs in
      const reg = await reqJson(`${base}/api/auth/register-caregiver`, {
        method: 'POST',
        body: { name: 'Meera', email: 'meera@family.test', password: 'Password123!' }
      });
      assert.equal(reg.status, 201);
      const cgCookie = reg.setCookie;
      const patientId = reg.data.patientId;
      assert.ok(cgCookie);

      // Sync medical history & medications
      const sync = await reqJson(`${base}/api/patient/sync`, {
        method: 'POST',
        cookie: cgCookie,
        body: {
          profile: {
            preferredName: 'Asha',
            medicalHistory: 'Mild cognitive decline, 2024',
            allergies: 'Penicillin',
            caregiverNotes: 'Sleeps well after evening walk',
            medications: [{ name: 'Donepezil', dosage: '5 mg', schedule: 'Night', notes: 'After dinner' }]
          },
          assignedTasks: [{ id: 't1', title: 'Drink water', prompt: 'Drink a glass', scheduledTime: '09:00', reminderEnabled: true }],
          summaries: [{ id: 's1', routineTitle: 'What Comes Next?', localDate: '2026-11-30', outcome: 'finished', result: 'independent' }]
        }
      });
      assert.equal(sync.status, 200);
      assert.equal(sync.data.patient.profile.medications[0].name, 'Donepezil');

      // Caregiver authorizes specific doctor Dr. Sen
      const grant = await reqJson(`${base}/api/doctor-grants`, {
        method: 'POST',
        cookie: cgCookie,
        body: { doctorName: 'Dr. A. Sen', doctorEmail: 'dr.sen@clinic.org', clinicId: 'WB-1234' }
      });
      assert.equal(grant.status, 201);
      const inviteCode = grant.data.inviteCode;
      const grantId = grant.data.grant.id;
      assert.ok(inviteCode);

      // Caregiver cannot access doctor routes
      assert.equal((await reqJson(`${base}/api/doctor/patients`, { cookie: cgCookie })).status, 403);

      // Wrong doctor email CANNOT redeem Dr. Sen's invite code
      const wrongDoc = await reqJson(`${base}/api/auth/accept-doctor-invite`, {
        method: 'POST',
        body: { email: 'stranger@clinic.org', inviteCode, name: 'Dr. Stranger', password: 'Password123!' }
      });
      assert.equal(wrongDoc.status, 403);

      // Dr. Sen redeems invite code with exact email
      const docAccept = await reqJson(`${base}/api/auth/accept-doctor-invite`, {
        method: 'POST',
        body: { email: 'dr.sen@clinic.org', inviteCode, name: 'Dr. A. Sen', password: 'DoctorPass99!' }
      });
      assert.equal(docAccept.status, 200);
      const docCookie = docAccept.setCookie;

      // Single-use invite code cannot be reused
      const reuse = await reqJson(`${base}/api/auth/accept-doctor-invite`, {
        method: 'POST',
        body: { email: 'dr.sen@clinic.org', inviteCode, name: 'Dr. A. Sen', password: 'DoctorPass99!' }
      });
      assert.equal(reuse.status, 403);

      // Dr. Sen signs out, then signs back in normally
      assert.equal((await reqJson(`${base}/api/auth/logout`, { method: 'POST', cookie: docCookie })).status, 200);
      assert.equal((await reqJson(`${base}/api/doctor/patients`, { cookie: docCookie })).status, 401);

      const docLogin = await reqJson(`${base}/api/auth/login`, {
        method: 'POST',
        body: { email: 'dr.sen@clinic.org', password: 'DoctorPass99!' }
      });
      assert.equal(docLogin.status, 200);
      const docCookie2 = docLogin.setCookie;

      // Dr. Sen views authorized patient history, medications & writes note
      const list = await reqJson(`${base}/api/doctor/patients`, { cookie: docCookie2 });
      assert.equal(list.data.patients.length, 1);
      assert.equal(list.data.patients[0].id, patientId);

      const detail = await reqJson(`${base}/api/doctor/patients/${patientId}`, { cookie: docCookie2 });
      assert.equal(detail.status, 200);
      assert.equal(detail.data.patient.profile.allergies, 'Penicillin');
      assert.equal(detail.data.patient.profile.medications[0].name, 'Donepezil');

      const note = await reqJson(`${base}/api/doctor/patients/${patientId}/notes`, {
        method: 'POST',
        cookie: docCookie2,
        body: { category: 'Medication review', date: '2026-11-30', text: 'Continue Donepezil 5mg.' }
      });
      assert.equal(note.status, 201);

      // Caregiver revokes Dr. Sen -> immediate 403
      const revoke = await reqJson(`${base}/api/doctor-grants/${grantId}`, { method: 'DELETE', cookie: cgCookie });
      assert.equal(revoke.status, 200);

      const denied = await reqJson(`${base}/api/doctor/patients/${patientId}`, { cookie: docCookie2 });
      assert.equal(denied.status, 403);
    });
  });
});
