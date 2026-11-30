import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';

export function loadLocalEnv(cwd = process.cwd()) {
  const envPath = resolve(cwd, '.env');
  if (!existsSync(envPath)) return;
  try {
    const raw = readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!(key in process.env)) {
        process.env[key] = val;
      }
    }
  } catch {
    // Ignore unreadable .env; runtime checks will surface missing config.
  }
}

export function isProductionEnv(env = process.env) {
  return env.NODE_ENV === 'production' || env.VERCEL_ENV === 'production';
}

export function sha256(value) {
  return createHash('sha256').update(String(value)).digest('hex');
}

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function createCollectionAdapter(list, persist) {
  const matches = (doc, query = {}) =>
    Object.entries(query).every(([k, v]) => {
      if (v && typeof v === 'object' && !Array.isArray(v) && '$gt' in v) {
        return doc[k] > v.$gt;
      }
      return doc[k] === v;
    });

  return {
    async findOne(query) {
      return list.find((d) => matches(d, query)) || null;
    },
    async findMany(query = {}, { sortBy, sortDir = -1, limit = 100 } = {}) {
      const out = list.filter((d) => matches(d, query));
      if (sortBy) {
        out.sort((a, b) => {
          const av = a[sortBy] ?? 0;
          const bv = b[sortBy] ?? 0;
          return (av < bv ? -1 : av > bv ? 1 : 0) * sortDir;
        });
      }
      return out.slice(0, limit);
    },
    async insertOne(doc) {
      const copy = structuredClone(doc);
      list.push(copy);
      persist?.();
      return copy;
    },
    async updateOne(query, setFields) {
      const idx = list.findIndex((d) => matches(d, query));
      if (idx < 0) return false;
      list[idx] = { ...list[idx], ...structuredClone(setFields) };
      persist?.();
      return true;
    },
    async upsertOne(query, doc) {
      const idx = list.findIndex((d) => matches(d, query));
      if (idx >= 0) {
        list[idx] = { ...list[idx], ...structuredClone(doc) };
      } else {
        list.push(structuredClone(doc));
      }
      persist?.();
      return true;
    },
    async deleteMany(query) {
      const before = list.length;
      for (let i = list.length - 1; i >= 0; i -= 1) {
        if (matches(list[i], query)) list.splice(i, 1);
      }
      if (list.length !== before) persist?.();
      return before - list.length;
    }
  };
}

export function createMemoryStore({ filePath = null } = {}) {
  let state = {
    users: [],
    sessions: [],
    patients: [],
    doctorGrants: [],
    clinicalNotes: [],
    auditLogs: []
  };
  if (filePath && existsSync(filePath)) {
    try {
      const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
      state = { ...state, ...parsed };
    } catch {
      // Start clean if file is corrupt
    }
  }
  const persist = filePath
    ? () => {
        mkdirSync(dirname(filePath), { recursive: true });
        writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf8');
      }
    : null;

  return {
    mode: filePath ? 'local-dev-file' : 'in-memory-test',
    configured: false,
    connected: false,
    users: createCollectionAdapter(state.users, persist),
    sessions: createCollectionAdapter(state.sessions, persist),
    patients: createCollectionAdapter(state.patients, persist),
    doctorGrants: createCollectionAdapter(state.doctorGrants, persist),
    clinicalNotes: createCollectionAdapter(state.clinicalNotes, persist),
    auditLogs: createCollectionAdapter(state.auditLogs, persist),
    async close() {}
  };
}

function wrapMongoCollection(col) {
  return {
    async findOne(query) {
      return col.findOne(query, { projection: { _id: 0 } });
    },
    async findMany(query = {}, { sortBy, sortDir = -1, limit = 100 } = {}) {
      let cursor = col.find(query, { projection: { _id: 0 } });
      if (sortBy) cursor = cursor.sort({ [sortBy]: sortDir });
      if (limit) cursor = cursor.limit(limit);
      return cursor.toArray();
    },
    async insertOne(doc) {
      const copy = structuredClone(doc);
      await col.insertOne(copy);
      delete copy._id;
      return copy;
    },
    async updateOne(query, setFields) {
      const res = await col.updateOne(query, { $set: structuredClone(setFields) });
      return res.matchedCount > 0;
    },
    async upsertOne(query, doc) {
      const copy = structuredClone(doc);
      await col.updateOne(query, { $set: copy }, { upsert: true });
      return true;
    },
    async deleteMany(query) {
      const res = await col.deleteMany(query);
      return res.deletedCount || 0;
    }
  };
}

export async function connectDatabase({ env = process.env, cwd = process.cwd(), devFilePath } = {}) {
  loadLocalEnv(cwd);
  const uri = String(env.MONGODB_URI || '').trim();
  const dbName = String(env.MONGODB_DB_NAME || 'familiar_play').trim() || 'familiar_play';

  if (!uri) {
    if (isProductionEnv(env)) {
      return {
        mode: 'unconfigured',
        configured: false,
        connected: false,
        error: 'MONGODB_URI is required in production.',
        async close() {}
      };
    }
    const fallbackPath = env.DEV_STORE_PATH !== undefined
      ? (env.DEV_STORE_PATH || null)
      : (devFilePath === undefined ? resolve(cwd, '.data', 'dev-store.json') : devFilePath);
    return createMemoryStore({
      filePath: fallbackPath
    });
  }

  let MongoClient;
  try {
    ({ MongoClient } = await import('mongodb'));
  } catch (error) {
    throw new Error(`MongoDB driver missing (${error.message}). Run npm install mongodb.`, { cause: error });
  }

  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 8000
  });
  await client.connect();
  const db = client.db(dbName);
  await db.command({ ping: 1 });

  const usersCol = db.collection('users');
  const sessionsCol = db.collection('sessions');
  const patientsCol = db.collection('patients');
  const grantsCol = db.collection('doctor_grants');
  const notesCol = db.collection('clinical_notes');
  const auditCol = db.collection('audit_logs');

  await Promise.all([
    usersCol.createIndex({ email: 1 }, { unique: true }),
    usersCol.createIndex({ id: 1 }, { unique: true }),
    sessionsCol.createIndex({ tokenHash: 1 }, { unique: true }),
    sessionsCol.createIndex({ expiresAtDate: 1 }, { expireAfterSeconds: 0 }),
    patientsCol.createIndex({ id: 1 }, { unique: true }),
    patientsCol.createIndex({ caregiverUserId: 1 }),
    grantsCol.createIndex({ id: 1 }, { unique: true }),
    grantsCol.createIndex({ patientId: 1, doctorEmail: 1 }, { unique: true }),
    grantsCol.createIndex({ inviteCodeHash: 1 }, { sparse: true }),
    notesCol.createIndex({ id: 1 }, { unique: true }),
    notesCol.createIndex({ patientId: 1, createdAt: -1 }),
    auditCol.createIndex({ patientId: 1, at: -1 })
  ]);

  return {
    mode: 'mongodb-atlas',
    configured: true,
    connected: true,
    dbName,
    users: wrapMongoCollection(usersCol),
    sessions: wrapMongoCollection(sessionsCol),
    patients: wrapMongoCollection(patientsCol),
    doctorGrants: wrapMongoCollection(grantsCol),
    clinicalNotes: wrapMongoCollection(notesCol),
    auditLogs: wrapMongoCollection(auditCol),
    async close() {
      await client.close();
    }
  };
}

export function newId(prefix = 'id') {
  return `${prefix}-${randomUUID()}`;
}
