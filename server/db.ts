import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { DatabaseSchema } from './types';
import { computeAllMatches } from './matching';

const IS_VERCEL = process.env.VERCEL === '1';
const DATA_DIR = IS_VERCEL
  ? path.resolve('/tmp', 'campusfind-data')
  : path.resolve(process.cwd(), 'data');
const DB_PATH = path.resolve(DATA_DIR, 'campusfind.json');
export const UPLOADS_DIR = IS_VERCEL
  ? path.resolve('/tmp', 'campusfind-uploads')
  : path.resolve(process.cwd(), 'uploads');

export function ensureDirectories(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const actual = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function buildSeedDatabase(): DatabaseSchema {
  return {
    students: [],
    items: [],
    messages: [],
    claims: [],
    sessions: [],
    admin: {
      claimed: false,
      passwordHash: '',
      fullName: 'CampusFind Administrator',
      email: 'admin@campus.edu',
      updatedAt: new Date().toISOString(),
    },
  };
}

let cachedDb: DatabaseSchema | null = null;

export function loadDb(): DatabaseSchema {
  ensureDirectories();
  if (cachedDb) return cachedDb;

  if (!fs.existsSync(DB_PATH)) {
    cachedDb = buildSeedDatabase();
    saveDb(cachedDb);
    return cachedDb;
  }

  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as DatabaseSchema;
    if (!Array.isArray(parsed.students) || !Array.isArray(parsed.items)) {
      throw new Error('Malformed DB file');
    }
    if (!Array.isArray(parsed.messages)) parsed.messages = [];
    if (!Array.isArray(parsed.claims)) parsed.claims = [];
    if (!Array.isArray(parsed.sessions)) parsed.sessions = [];
    if (!parsed.admin) {
      parsed.admin = {
        claimed: false,
        passwordHash: '',
        fullName: 'CampusFind Administrator',
        email: 'admin@campus.edu',
        updatedAt: new Date().toISOString(),
      };
    }
    cachedDb = parsed;
    return cachedDb;
  } catch {
    cachedDb = buildSeedDatabase();
    saveDb(cachedDb);
    return cachedDb;
  }
}

export function saveDb(db: DatabaseSchema): void {
  ensureDirectories();
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
  cachedDb = db;
}

export function syncItemMatchStatuses(db: DatabaseSchema): void {
  const matchMap = computeAllMatches(db.items);
  for (const item of db.items) {
    if (item.status === 'Returned') continue;
    const hasMatch = (matchMap.get(item.id)?.length ?? 0) > 0;
    if (hasMatch) {
      item.status = 'Possible Match';
    } else {
      item.status = item.type === 'lost' ? 'Lost' : 'Found';
    }
  }
}
