import { Binary, MongoClient, type Db } from 'mongodb';
import fs from 'fs';
import path from 'path';
import {
  UPLOADS_DIR,
  ensureDirectories,
  loadDb,
  saveDb,
  syncItemMatchStatuses,
} from './db';
import type {
  AdminConfig,
  ClaimRecord,
  DatabaseSchema,
  ItemRecord,
  MessageRecord,
  SessionRecord,
  StudentRecord,
} from './types';

interface UploadDoc {
  filename: string;
  mime: string;
  data: Binary;
  size: number;
  createdAt: string;
}

interface AdminDoc extends AdminConfig {
  _id: string;
}

const ADMIN_DOC_ID = 'admin_config';

let mongoClient: MongoClient | null = null;
let mongoDb: Db | null = null;
let connectingPromise: Promise<Db> | null = null;

function getMongoUri(): string {
  const raw = (process.env.MONGODB_URI || '').trim();
  if (
    (raw.startsWith('"') && raw.endsWith('"')) ||
    (raw.startsWith("'") && raw.endsWith("'"))
  ) {
    return raw.slice(1, -1).trim();
  }
  return raw;
}

function getMongoDbName(): string {
  return (process.env.MONGODB_DB_NAME || 'campusfind').trim() || 'campusfind';
}

export function isMongoConfigured(): boolean {
  const uri = getMongoUri();
  return uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://');
}

let lastMongoIssue: string | null = null;

function classifyMongoError(err: unknown): string {
  const e = err as { name?: string; code?: number; message?: string };
  const msg = String(e?.message || '');
  const name = String(e?.name || '');
  if (name === 'MongoParseError' || /invalid scheme|connection string/i.test(msg)) {
    return 'invalid_uri';
  }
  if (e?.code === 8000 || e?.code === 18 || /authentication failed|bad auth/i.test(msg)) {
    return 'auth_failed';
  }
  if (/ENOTFOUND|querySrv|EAI_AGAIN|ECONNREFUSED/i.test(msg)) {
    return 'dns_error';
  }
  if (/whitelist|IP|SSL|TLS|alert internal error|alert number 80|timed out|selection timed out/i.test(msg)) {
    return 'network_blocked';
  }
  return 'connection_failed';
}

export function getLastMongoIssue(): string | null {
  return lastMongoIssue;
}

export function getMongoIssueHint(code: string | null): string {
  switch (code) {
    case 'invalid_uri':
      return 'MONGODB_URI format is invalid. Use your full mongodb+srv:// connection string with no extra quotes or spaces.';
    case 'auth_failed':
      return 'MongoDB authentication failed. Verify the database username and password in MONGODB_URI (URL-encode special characters in the password).';
    case 'dns_error':
      return 'MongoDB cluster hostname could not be resolved. Double-check the cluster address in MONGODB_URI.';
    case 'network_blocked':
      return 'MongoDB Atlas blocked or timed out the connection. In MongoDB Atlas → Network Access, allow 0.0.0.0/0 (or your host IP) and retry.';
    default:
      return 'Database connection unavailable. Please verify MONGODB_URI and MongoDB Atlas Network Access.';
  }
}

async function getMongoDb(): Promise<Db> {
  if (mongoDb) return mongoDb;
  if (connectingPromise) return connectingPromise;

  const uri = getMongoUri();
  if (!uri) {
    throw new Error('MONGODB_URI is not configured.');
  }

  connectingPromise = (async () => {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
    await client.connect();
    const db = client.db(getMongoDbName());

    // Create safe unique and query indexes idempotently
    await Promise.all([
      db.collection<StudentRecord>('students').createIndex({ id: 1 }, { unique: true }),
      db.collection<StudentRecord>('students').createIndex({ email: 1 }, { unique: true }),
      db.collection<StudentRecord>('students').createIndex({ studentId: 1 }, { unique: true }),
      db.collection<ItemRecord>('items').createIndex({ id: 1 }, { unique: true }),
      db.collection<ItemRecord>('items').createIndex({ reporterId: 1 }),
      db.collection<ItemRecord>('items').createIndex({ createdAt: -1 }),
      db.collection<MessageRecord>('messages').createIndex({ id: 1 }, { unique: true }),
      db.collection<MessageRecord>('messages').createIndex({ itemId: 1, createdAt: 1 }),
      db.collection<MessageRecord>('messages').createIndex({ recipientId: 1, read: 1 }),
      db.collection<ClaimRecord>('claims').createIndex({ id: 1 }, { unique: true }),
      db.collection<ClaimRecord>('claims').createIndex({ itemId: 1 }),
      db.collection<SessionRecord>('sessions').createIndex({ token: 1 }, { unique: true }),
      db.collection<SessionRecord>('sessions').createIndex({ expiresAt: 1 }),
      db.collection<UploadDoc>('uploads').createIndex({ filename: 1 }, { unique: true }),
    ]);

    mongoClient = client;
    mongoDb = db;
    lastMongoIssue = null;
    return db;
  })().catch((err) => {
    connectingPromise = null;
    lastMongoIssue = classifyMongoError(err);
    console.error('MongoDB connection error:', lastMongoIssue);
    throw new Error('Database connection unavailable.');
  });

  return connectingPromise;
}

export async function closeMongo(): Promise<void> {
  if (mongoClient) {
    await mongoClient.close().catch(() => {});
    mongoClient = null;
    mongoDb = null;
    connectingPromise = null;
  }
}

export async function pingDatabase(): Promise<'mongodb' | 'local'> {
  if (!isMongoConfigured()) return 'local';
  const db = await getMongoDb();
  await db.command({ ping: 1 });
  return 'mongodb';
}

function stripMongoId<T extends object>(doc: T & { _id?: unknown }): T {
  const { _id: _ignored, ...rest } = doc;
  return rest as T;
}

const DEFAULT_ADMIN: AdminConfig = {
  claimed: false,
  passwordHash: '',
  fullName: 'CampusFind Administrator',
  email: 'admin@campus.edu',
  updatedAt: new Date().toISOString(),
};

export async function readSnapshot(): Promise<DatabaseSchema> {
  if (!isMongoConfigured()) {
    return loadDb();
  }

  const db = await getMongoDb();
  const [students, items, messages, claims, sessions, adminDoc] = await Promise.all([
    db.collection<StudentRecord>('students').find({}).toArray(),
    db.collection<ItemRecord>('items').find({}).toArray(),
    db.collection<MessageRecord>('messages').find({}).toArray(),
    db.collection<ClaimRecord>('claims').find({}).toArray(),
    db.collection<SessionRecord>('sessions').find({}).toArray(),
    db.collection<AdminDoc>('settings').findOne({ _id: ADMIN_DOC_ID }),
  ]);

  return {
    students: students.map((s) => stripMongoId(s)),
    items: items.map((i) => stripMongoId(i)),
    messages: messages.map((m) => stripMongoId(m)),
    claims: claims.map((c) => stripMongoId(c)),
    sessions: sessions.map((s) => stripMongoId(s)),
    admin: adminDoc
      ? {
          claimed: Boolean(adminDoc.claimed),
          passwordHash: String(adminDoc.passwordHash || ''),
          fullName: String(adminDoc.fullName || 'CampusFind Administrator'),
          email: String(adminDoc.email || 'admin@campus.edu'),
          updatedAt: String(adminDoc.updatedAt || new Date().toISOString()),
        }
      : { ...DEFAULT_ADMIN },
  };
}

// Targeted MongoDB writes (safe for concurrent users and serverless restarts)
export const store = {
  // Students
  async listStudents(): Promise<StudentRecord[]> {
    if (!isMongoConfigured()) return loadDb().students;
    const db = await getMongoDb();
    const docs = await db.collection<StudentRecord>('students').find({}).toArray();
    return docs.map((d) => stripMongoId(d));
  },

  async findStudentByEmail(email: string): Promise<StudentRecord | null> {
    const normalized = email.trim().toLowerCase();
    if (!isMongoConfigured()) {
      return loadDb().students.find((s) => s.email.toLowerCase() === normalized) ?? null;
    }
    const db = await getMongoDb();
    const doc = await db.collection<StudentRecord>('students').findOne({ email: normalized });
    return doc ? stripMongoId(doc) : null;
  },

  async findStudentByStudentId(studentId: string): Promise<StudentRecord | null> {
    const normalized = studentId.trim().toUpperCase();
    if (!isMongoConfigured()) {
      return loadDb().students.find((s) => s.studentId.toUpperCase() === normalized) ?? null;
    }
    const db = await getMongoDb();
    const doc = await db.collection<StudentRecord>('students').findOne({ studentId: normalized });
    return doc ? stripMongoId(doc) : null;
  },

  async findStudentByIdentifier(identifier: string): Promise<StudentRecord | null> {
    const trimmed = identifier.trim();
    const lower = trimmed.toLowerCase();
    const upper = trimmed.toUpperCase();
    if (!isMongoConfigured()) {
      return (
        loadDb().students.find(
          (s) => s.email.toLowerCase() === lower || s.studentId.toUpperCase() === upper,
        ) ?? null
      );
    }
    const db = await getMongoDb();
    const doc = await db.collection<StudentRecord>('students').findOne({
      $or: [{ email: lower }, { studentId: upper }],
    });
    return doc ? stripMongoId(doc) : null;
  },

  async insertStudent(student: StudentRecord): Promise<void> {
    if (!isMongoConfigured()) {
      const db = loadDb();
      db.students.push(student);
      saveDb(db);
      return;
    }
    const db = await getMongoDb();
    await db.collection<StudentRecord>('students').insertOne({ ...student });
  },

  async setStudentActive(id: string, active: boolean): Promise<StudentRecord | null> {
    if (!isMongoConfigured()) {
      const db = loadDb();
      const s = db.students.find((x) => x.id === id);
      if (!s) return null;
      s.active = active;
      if (!active) db.sessions = db.sessions.filter((sess) => sess.userId !== id);
      saveDb(db);
      return s;
    }
    const db = await getMongoDb();
    await db.collection<StudentRecord>('students').updateOne({ id }, { $set: { active } });
    if (!active) {
      await db.collection<SessionRecord>('sessions').deleteMany({ userId: id });
    }
    const updated = await db.collection<StudentRecord>('students').findOne({ id });
    return updated ? stripMongoId(updated) : null;
  },

  // Admin settings
  async getAdminConfig(): Promise<AdminConfig> {
    if (!isMongoConfigured()) return loadDb().admin;
    const db = await getMongoDb();
    const doc = await db.collection<AdminDoc>('settings').findOne({ _id: ADMIN_DOC_ID });
    if (!doc) return { ...DEFAULT_ADMIN };
    return {
      claimed: Boolean(doc.claimed),
      passwordHash: String(doc.passwordHash || ''),
      fullName: String(doc.fullName || 'CampusFind Administrator'),
      email: String(doc.email || 'admin@campus.edu'),
      updatedAt: String(doc.updatedAt || new Date().toISOString()),
    };
  },

  async saveAdminConfig(config: AdminConfig): Promise<void> {
    if (!isMongoConfigured()) {
      const db = loadDb();
      db.admin = { ...config };
      saveDb(db);
      return;
    }
    const db = await getMongoDb();
    await db.collection<AdminDoc>('settings').updateOne(
      { _id: ADMIN_DOC_ID },
      { $set: { ...config } },
      { upsert: true },
    );
  },

  // Sessions
  async insertSession(session: SessionRecord): Promise<void> {
    if (!isMongoConfigured()) {
      const db = loadDb();
      const now = Date.now();
      db.sessions = db.sessions.filter((s) => new Date(s.expiresAt).getTime() > now);
      db.sessions.push(session);
      saveDb(db);
      return;
    }
    const db = await getMongoDb();
    const nowIso = new Date().toISOString();
    await db.collection<SessionRecord>('sessions').deleteMany({ expiresAt: { $lte: nowIso } });
    await db.collection<SessionRecord>('sessions').insertOne({ ...session });
  },

  async findSession(token: string): Promise<SessionRecord | null> {
    if (!isMongoConfigured()) {
      return loadDb().sessions.find((s) => s.token === token) ?? null;
    }
    const db = await getMongoDb();
    const doc = await db.collection<SessionRecord>('sessions').findOne({ token });
    return doc ? stripMongoId(doc) : null;
  },

  async deleteSession(token: string): Promise<void> {
    if (!isMongoConfigured()) {
      const db = loadDb();
      db.sessions = db.sessions.filter((s) => s.token !== token);
      saveDb(db);
      return;
    }
    const db = await getMongoDb();
    await db.collection<SessionRecord>('sessions').deleteOne({ token });
  },

  // Items
  async listItems(): Promise<ItemRecord[]> {
    if (!isMongoConfigured()) return loadDb().items;
    const db = await getMongoDb();
    const docs = await db.collection<ItemRecord>('items').find({}).sort({ createdAt: -1 }).toArray();
    return docs.map((d) => stripMongoId(d));
  },

  async insertItem(item: ItemRecord): Promise<void> {
    if (!isMongoConfigured()) {
      const db = loadDb();
      db.items.unshift(item);
      syncItemMatchStatuses(db);
      saveDb(db);
      return;
    }
    const db = await getMongoDb();
    await db.collection<ItemRecord>('items').insertOne({ ...item });
    await this.syncMatchStatuses();
  },

  async updateItem(item: ItemRecord, resync = true): Promise<void> {
    if (!isMongoConfigured()) {
      const db = loadDb();
      const idx = db.items.findIndex((i) => i.id === item.id);
      if (idx >= 0) db.items[idx] = item;
      if (resync) syncItemMatchStatuses(db);
      saveDb(db);
      return;
    }
    const db = await getMongoDb();
    await db.collection<ItemRecord>('items').replaceOne({ id: item.id }, { ...item });
    if (resync) await this.syncMatchStatuses();
  },

  async deleteItemCascade(id: string): Promise<boolean> {
    if (!isMongoConfigured()) {
      const db = loadDb();
      const existed = db.items.some((i) => i.id === id);
      if (!existed) return false;
      db.items = db.items.filter((i) => i.id !== id);
      db.messages = db.messages.filter((m) => m.itemId !== id);
      db.claims = db.claims.filter((c) => c.itemId !== id);
      syncItemMatchStatuses(db);
      saveDb(db);
      return true;
    }
    const db = await getMongoDb();
    const res = await db.collection<ItemRecord>('items').deleteOne({ id });
    if (res.deletedCount === 0) return false;
    await Promise.all([
      db.collection<MessageRecord>('messages').deleteMany({ itemId: id }),
      db.collection<ClaimRecord>('claims').deleteMany({ itemId: id }),
    ]);
    await this.syncMatchStatuses();
    return true;
  },

  async syncMatchStatuses(): Promise<void> {
    if (!isMongoConfigured()) {
      const db = loadDb();
      syncItemMatchStatuses(db);
      saveDb(db);
      return;
    }
    const db = await getMongoDb();
    const docs = await db.collection<ItemRecord>('items').find({}).toArray();
    const items = docs.map((d) => stripMongoId(d));
    const snapshot: DatabaseSchema = {
      students: [],
      items,
      messages: [],
      claims: [],
      sessions: [],
      admin: DEFAULT_ADMIN,
    };
    const prevStatuses = new Map(items.map((i) => [i.id, i.status]));
    syncItemMatchStatuses(snapshot);

    const ops = snapshot.items
      .filter((i) => prevStatuses.get(i.id) !== i.status)
      .map((i) => ({
        updateOne: {
          filter: { id: i.id },
          update: { $set: { status: i.status } },
        },
      }));

    if (ops.length > 0) {
      await db.collection<ItemRecord>('items').bulkWrite(ops);
    }
  },

  // Messages
  async listMessages(): Promise<MessageRecord[]> {
    if (!isMongoConfigured()) return loadDb().messages;
    const db = await getMongoDb();
    const docs = await db.collection<MessageRecord>('messages').find({}).sort({ createdAt: 1 }).toArray();
    return docs.map((d) => stripMongoId(d));
  },

  async insertMessage(msg: MessageRecord): Promise<void> {
    if (!isMongoConfigured()) {
      const db = loadDb();
      db.messages.push(msg);
      saveDb(db);
      return;
    }
    const db = await getMongoDb();
    await db.collection<MessageRecord>('messages').insertOne({ ...msg });
  },

  async markMessagesRead(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    if (!isMongoConfigured()) {
      const idSet = new Set(ids);
      const db = loadDb();
      for (const m of db.messages) {
        if (idSet.has(m.id)) m.read = true;
      }
      saveDb(db);
      return;
    }
    const db = await getMongoDb();
    await db.collection<MessageRecord>('messages').updateMany(
      { id: { $in: ids } },
      { $set: { read: true } },
    );
  },

  // Claims
  async listClaims(): Promise<ClaimRecord[]> {
    if (!isMongoConfigured()) return loadDb().claims;
    const db = await getMongoDb();
    const docs = await db.collection<ClaimRecord>('claims').find({}).sort({ createdAt: -1 }).toArray();
    return docs.map((d) => stripMongoId(d));
  },

  async insertClaim(claim: ClaimRecord): Promise<void> {
    if (!isMongoConfigured()) {
      const db = loadDb();
      db.claims.unshift(claim);
      saveDb(db);
      return;
    }
    const db = await getMongoDb();
    await db.collection<ClaimRecord>('claims').insertOne({ ...claim });
  },

  async updateClaim(claim: ClaimRecord): Promise<void> {
    if (!isMongoConfigured()) {
      const db = loadDb();
      const idx = db.claims.findIndex((c) => c.id === claim.id);
      if (idx >= 0) db.claims[idx] = claim;
      saveDb(db);
      return;
    }
    const db = await getMongoDb();
    await db.collection<ClaimRecord>('claims').replaceOne({ id: claim.id }, { ...claim });
  },

  async rejectOtherPendingClaims(itemId: string, exceptClaimId: string, note: string): Promise<void> {
    const now = new Date().toISOString();
    if (!isMongoConfigured()) {
      const db = loadDb();
      for (const other of db.claims) {
        if (other.itemId === itemId && other.id !== exceptClaimId && other.status === 'pending') {
          other.status = 'rejected';
          other.adminNote = note;
          other.updatedAt = now;
        }
      }
      saveDb(db);
      return;
    }
    const db = await getMongoDb();
    await db.collection<ClaimRecord>('claims').updateMany(
      { itemId, id: { $ne: exceptClaimId }, status: 'pending' },
      { $set: { status: 'rejected', adminNote: note, updatedAt: now } },
    );
  },

  // Image Uploads (MongoDB-persisted in production so photos survive container restarts)
  async saveUpload(filename: string, mime: string, buffer: Buffer): Promise<void> {
    if (!isMongoConfigured()) {
      ensureDirectories();
      const targetPath = path.resolve(UPLOADS_DIR, filename);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        throw new Error('Invalid upload destination.');
      }
      fs.writeFileSync(targetPath, buffer);
      return;
    }
    const db = await getMongoDb();
    await db.collection<UploadDoc>('uploads').updateOne(
      { filename },
      {
        $set: {
          filename,
          mime,
          data: new Binary(buffer),
          size: buffer.length,
          createdAt: new Date().toISOString(),
        },
      },
      { upsert: true },
    );
  },

  async getUpload(filename: string): Promise<{ mime: string; buffer: Buffer } | null> {
    if (!isMongoConfigured()) {
      const resolvedPath = path.resolve(UPLOADS_DIR, filename);
      if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
        return null;
      }
      const ext = path.extname(filename).toLowerCase();
      const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      return { mime, buffer: fs.readFileSync(resolvedPath) };
    }
    const db = await getMongoDb();
    const doc = await db.collection<UploadDoc>('uploads').findOne({ filename });
    if (!doc || !doc.data) return null;
    const byteLength = doc.data.length();
    const raw = doc.data.buffer;
    return {
      mime: doc.mime,
      buffer: Buffer.from(raw.subarray(0, byteLength)),
    };
  },
};
