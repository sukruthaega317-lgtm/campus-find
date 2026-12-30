import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import {
  ensureDirectories,
  generateId,
  hashPassword,
  verifyPassword,
} from './db';
import { buildMatchCandidates, computeAllMatches } from './matching';
import {
  getLastMongoIssue,
  getMongoIssueHint,
  isMongoConfigured,
  pingDatabase,
  readSnapshot,
  store,
} from './store';
import {
  ITEM_CATEGORIES,
  ITEM_STATUSES,
  type ItemCategory,
  type ItemDTO,
  type ItemRecord,
  type ItemStatus,
  type PublicReporter,
  type ReportType,
  type StudentRecord,
  type UserRole,
} from './types';

dotenv.config();

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SAFE_UPLOAD_FILE_RE = /^[a-zA-Z0-9_-]+\.(jpg|png|webp)$/;
const SAFE_ASSET_FILE_RE = /^\/src\/assets\/images\/[a-zA-Z0-9_-]+\.(jpg|png|webp)$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface AuthContext {
  userId: string;
  role: UserRole;
  fullName: string;
  email: string;
  studentId: string;
  department: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
      sessionToken?: string;
    }
  }
}

type AsyncRoute = (req: Request, res: Response, next: NextFunction) => Promise<void>;

function asyncHandler(fn: AsyncRoute) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch((err) => {
      const mongoErr = err as { code?: number; keyPattern?: Record<string, unknown>; message?: string };
      if (mongoErr?.code === 11000) {
        if (!res.headersSent) {
          if (mongoErr.keyPattern?.email) {
            res.status(409).json({ error: 'An account with this college email already exists.' });
          } else if (mongoErr.keyPattern?.studentId) {
            res.status(409).json({ error: 'An account with this Student ID is already registered.' });
          } else {
            res.status(409).json({ error: 'A record with that unique value already exists.' });
          }
        }
        return;
      }
      if (mongoErr?.message === 'Database connection unavailable.') {
        if (!res.headersSent) {
          res.status(503).json({
            error: getMongoIssueHint(getLastMongoIssue()),
          });
        }
        return;
      }
      console.error('API error:', err instanceof Error ? err.message : 'Unknown error');
      if (!res.headersSent) {
        res.status(500).json({ error: 'An unexpected server error occurred. Please try again.' });
      }
    });
  };
}

function getEnvAdminPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function isSafeString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function isValidImagePath(val: unknown): string | null {
  if (val === undefined || val === null || val === '') return '';
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (trimmed === '') return '';
  if (SAFE_ASSET_FILE_RE.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/uploads/')) {
    const base = trimmed.slice('/uploads/'.length);
    if (SAFE_UPLOAD_FILE_RE.test(base)) return `/uploads/${base}`;
  }
  return null;
}

function detectImageExtension(buffer: Buffer): { ext: 'jpg' | 'png' | 'webp'; mime: string } | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

function maskStudentCode(code: string): string {
  if (code.length <= 4) return code;
  return `${code.slice(0, 4)}•••${code.slice(-2)}`;
}

function buildReporterMap(students: StudentRecord[]): Map<string, PublicReporter> {
  const map = new Map<string, PublicReporter>();
  for (const s of students) {
    map.set(s.id, {
      id: s.id,
      fullName: s.fullName,
      department: s.department || 'General Studies',
      studentCode: maskStudentCode(s.studentId),
    });
  }
  map.set('admin_system', {
    id: 'admin_system',
    fullName: 'CampusFind Office',
    department: 'Campus Administration',
    studentCode: 'ADMIN',
  });
  return map;
}

function toItemDTO(
  item: ItemRecord,
  reporterMap: Map<string, PublicReporter>,
  matchMap: Map<string, Array<{ matchedId: string; score: number; reasons: string[] }>>,
): ItemDTO {
  const reporter = reporterMap.get(item.reporterId) ?? {
    id: item.reporterId,
    fullName: 'Campus Student',
    department: 'Student Body',
    studentCode: 'STU',
  };
  const possibleMatchCount = item.status === 'Returned' ? 0 : (matchMap.get(item.id)?.length ?? 0);
  return {
    id: item.id,
    reporterId: item.reporterId,
    reporter,
    type: item.type,
    title: item.title,
    category: item.category,
    description: item.description,
    location: item.location,
    eventDate: item.eventDate,
    imagePath: item.imagePath,
    status: item.status,
    possibleMatchCount,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

async function createSession(userId: string, role: UserRole): Promise<string> {
  const now = Date.now();
  const token = crypto.randomBytes(32).toString('hex');
  await store.insertSession({
    token,
    userId,
    role,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
  });
  return token;
}

async function resolveAuth(req: Request): Promise<{ auth: AuthContext; token: string } | null> {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  if (!token || token.length < 20) return null;

  const session = await store.findSession(token);
  if (!session) return null;
  if (new Date(session.expiresAt).getTime() <= Date.now()) {
    await store.deleteSession(token);
    return null;
  }

  if (session.role === 'admin' && session.userId === 'admin_system') {
    const admin = await store.getAdminConfig();
    return {
      token,
      auth: {
        userId: 'admin_system',
        role: 'admin',
        fullName: admin.fullName || 'CampusFind Administrator',
        email: admin.email || 'admin@campus.edu',
        studentId: 'ADMIN',
        department: 'Campus Administration',
      },
    };
  }

  const students = await store.listStudents();
  const student = students.find((s) => s.id === session.userId);
  if (!student || !student.active) return null;
  return {
    token,
    auth: {
      userId: student.id,
      role: student.role,
      fullName: student.fullName,
      email: student.email,
      studentId: student.studentId,
      department: student.department,
    },
  };
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  resolveAuth(req)
    .then((resolved) => {
      if (!resolved) {
        res.status(401).json({ error: 'Please sign in to continue.' });
        return;
      }
      req.auth = resolved.auth;
      req.sessionToken = resolved.token;
      next();
    })
    .catch((err) => {
      console.error('Auth error:', err instanceof Error ? err.message : 'Unknown error');
      res.status(503).json({ error: 'Authentication service temporarily unavailable.' });
    });
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  resolveAuth(req)
    .then((resolved) => {
      if (!resolved) {
        res.status(401).json({ error: 'Administrator sign-in required.' });
        return;
      }
      if (resolved.auth.role !== 'admin') {
        res.status(403).json({ error: 'Administrator access required for this action.' });
        return;
      }
      req.auth = resolved.auth;
      req.sessionToken = resolved.token;
      next();
    })
    .catch((err) => {
      console.error('Admin auth error:', err instanceof Error ? err.message : 'Unknown error');
      res.status(503).json({ error: 'Authentication service temporarily unavailable.' });
    });
}

function timingSafeStringMatch(input: string, expected: string): boolean {
  const a = Buffer.from(input, 'utf-8');
  const b = Buffer.from(expected, 'utf-8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createApiApp(): express.Express {
  if (!isMongoConfigured()) {
    try {
      ensureDirectories();
    } catch {
      // Serverless read-only filesystems fall back to /tmp or MongoDB
    }
  }

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '6mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  // Prevent browser auto-requests for /favicon.ico from logging 404 errors
  app.get('/favicon.ico', (_req, res) => {
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.status(200).send(
      '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" fill="none"><rect width="32" height="32" rx="8" fill="#142B4A"/><path d="M16 6.5C11.86 6.5 8.5 9.86 8.5 14C8.5 19.35 16 25.5 16 25.5C16 25.5 23.5 19.35 23.5 14C23.5 9.86 20.14 6.5 16 6.5Z" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="14" r="2.75" fill="#60A5FA"/></svg>',
    );
  });

  // Serve uploaded images safely (MongoDB-backed when MONGODB_URI is set, local folder otherwise)
  app.get(
    '/uploads/:filename',
    asyncHandler(async (req, res) => {
      const safeName = path.basename(req.params.filename || '');
      if (!SAFE_UPLOAD_FILE_RE.test(safeName)) {
        res.status(400).json({ error: 'Invalid file name.' });
        return;
      }
      const file = await store.getUpload(safeName);
      if (!file) {
        res.status(404).json({ error: 'Image not found.' });
        return;
      }
      res.setHeader('Content-Type', file.mime);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.send(file.buffer);
    }),
  );

  // ---------- Health Check ----------
  app.get(
    '/api/health',
    asyncHandler(async (_req, res) => {
      try {
        const database = await pingDatabase();
        res.json({ status: 'ok', database });
      } catch {
        const issue = getLastMongoIssue();
        res.status(503).json({
          status: 'degraded',
          database: 'unreachable',
          reason: issue || 'connection_failed',
          hint: getMongoIssueHint(issue),
        });
      }
    }),
  );

  // ---------- Auth Endpoints ----------

  app.get(
    '/api/admin/status',
    asyncHandler(async (_req, res) => {
      const admin = await store.getAdminConfig();
      const envPasscode = getEnvAdminPasscode();
      res.json({
        passcodeConfigured: envPasscode.length > 0,
        adminClaimed: admin.claimed,
        setupRequired: envPasscode.length === 0 && !admin.claimed,
      });
    }),
  );

  app.post(
    '/api/admin/claim',
    asyncHandler(async (req, res) => {
      const envPasscode = getEnvAdminPasscode();
      if (envPasscode.length > 0) {
        res.status(409).json({ error: 'Admin access is already configured via server environment.' });
        return;
      }
      const currentAdmin = await store.getAdminConfig();
      if (currentAdmin.claimed) {
        res.status(409).json({ error: 'Admin password has already been set up.' });
        return;
      }
      const fullName = isSafeString(req.body?.fullName, 80) || 'CampusFind Administrator';
      const email = isSafeString(req.body?.email, 120).toLowerCase() || 'admin@campus.edu';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Admin password must be at least 8 characters long.' });
        return;
      }
      if (password !== confirmPassword) {
        res.status(400).json({ error: 'Passwords do not match.' });
        return;
      }

      const nextAdmin = {
        claimed: true,
        passwordHash: hashPassword(password),
        fullName,
        email,
        updatedAt: new Date().toISOString(),
      };
      await store.saveAdminConfig(nextAdmin);

      const token = await createSession('admin_system', 'admin');
      res.status(201).json({
        token,
        user: {
          userId: 'admin_system',
          role: 'admin',
          fullName: nextAdmin.fullName,
          email: nextAdmin.email,
          studentId: 'ADMIN',
          department: 'Campus Administration',
        },
      });
    }),
  );

  app.post(
    '/api/auth/admin-login',
    asyncHandler(async (req, res) => {
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!password) {
        res.status(400).json({ error: 'Please enter the administrator password.' });
        return;
      }
      const admin = await store.getAdminConfig();
      const envPasscode = getEnvAdminPasscode();

      let authorized = false;
      if (envPasscode.length > 0) {
        authorized = timingSafeStringMatch(password, envPasscode);
      } else if (admin.claimed && admin.passwordHash) {
        authorized = verifyPassword(password, admin.passwordHash);
      } else {
        res.status(400).json({
          error: 'Admin access has not been claimed yet. Use the first-run setup form below.',
          setupRequired: true,
        });
        return;
      }

      if (!authorized) {
        res.status(401).json({ error: 'Invalid administrator password.' });
        return;
      }

      const token = await createSession('admin_system', 'admin');
      res.json({
        token,
        user: {
          userId: 'admin_system',
          role: 'admin',
          fullName: admin.fullName || 'CampusFind Administrator',
          email: admin.email || 'admin@campus.edu',
          studentId: 'ADMIN',
          department: 'Campus Administration',
        },
      });
    }),
  );

  app.post(
    '/api/auth/register',
    asyncHandler(async (req, res) => {
      const fullName = isSafeString(req.body?.fullName, 100);
      const studentId = isSafeString(req.body?.studentId, 32).toUpperCase();
      const email = isSafeString(req.body?.email, 120).toLowerCase();
      const department = isSafeString(req.body?.department, 80) || 'General Studies';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

      if (fullName.length < 2) {
        res.status(400).json({ error: 'Please enter your full name.' });
        return;
      }
      if (!/^[A-Z0-9-]{4,24}$/.test(studentId)) {
        res.status(400).json({ error: 'Student ID must be 4–24 letters, numbers, or hyphens.' });
        return;
      }
      if (!EMAIL_RE.test(email)) {
        res.status(400).json({ error: 'Please enter a valid college email address.' });
        return;
      }
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
        return;
      }
      if (password !== confirmPassword) {
        res.status(400).json({ error: 'Password and confirm password do not match.' });
        return;
      }

      const [existingEmail, existingStudentId] = await Promise.all([
        store.findStudentByEmail(email),
        store.findStudentByStudentId(studentId),
      ]);
      if (existingEmail) {
        res.status(409).json({ error: 'An account with this college email already exists.' });
        return;
      }
      if (existingStudentId) {
        res.status(409).json({ error: 'An account with this Student ID is already registered.' });
        return;
      }

      const record: StudentRecord = {
        id: generateId('stu'),
        studentId,
        fullName,
        email,
        department,
        passwordHash: hashPassword(password),
        role: 'student',
        active: true,
        createdAt: new Date().toISOString(),
      };

      await store.insertStudent(record);
      res.status(201).json({
        ok: true,
        message: 'Account created successfully! Please sign in with your college email or Student ID.',
        user: {
          userId: record.id,
          role: record.role,
          fullName: record.fullName,
          email: record.email,
          studentId: record.studentId,
          department: record.department,
        },
      });
    }),
  );

  app.post(
    '/api/auth/login',
    asyncHandler(async (req, res) => {
      const identifier = isSafeString(req.body?.identifier, 120);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!identifier || !password) {
        res.status(400).json({ error: 'Please enter your student email or ID and password.' });
        return;
      }

      const student = await store.findStudentByIdentifier(identifier);

      if (!student || student.isDemo || !verifyPassword(password, student.passwordHash)) {
        res.status(401).json({ error: 'Invalid credentials. Check your email/ID and password or create an account.' });
        return;
      }

      if (!student.active) {
        res.status(403).json({ error: 'This student account has been deactivated by an administrator.' });
        return;
      }

      const token = await createSession(student.id, student.role);
      res.json({
        token,
        user: {
          userId: student.id,
          role: student.role,
          fullName: student.fullName,
          email: student.email,
          studentId: student.studentId,
          department: student.department,
        },
      });
    }),
  );

  app.post('/api/auth/forgot-password', (req, res) => {
    const email = isSafeString(req.body?.email, 120);
    if (!EMAIL_RE.test(email)) {
      res.status(400).json({ error: 'Please enter a valid college email address.' });
      return;
    }
    res.json({
      message:
        'If an account matches that email, please contact the CampusFind Student Affairs Desk with your college ID to verify and reset your password.',
    });
  });

  app.post(
    '/api/auth/logout',
    asyncHandler(async (req, res) => {
      const resolved = await resolveAuth(req);
      if (resolved) {
        await store.deleteSession(resolved.token);
      }
      res.json({ ok: true });
    }),
  );

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ user: req.auth });
  });

  // ---------- Image Upload ----------

  app.post(
    '/api/uploads',
    requireAuth,
    asyncHandler(async (req, res) => {
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
      const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!match) {
        res.status(400).json({ error: 'Please upload a valid JPEG, PNG, or WebP image.' });
        return;
      }

      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
        res.status(400).json({ error: 'Image must be smaller than 4 MB.' });
        return;
      }

      const detected = detectImageExtension(buffer);
      if (!detected) {
        res.status(400).json({ error: 'Uploaded file does not appear to be a valid JPEG, PNG, or WebP image.' });
        return;
      }

      const filename = `cf_${crypto.randomBytes(12).toString('hex')}.${detected.ext}`;
      await store.saveUpload(filename, detected.mime, buffer);
      res.status(201).json({ path: `/uploads/${filename}`, size: buffer.length });
    }),
  );

  // ---------- Dashboard ----------

  app.get(
    '/api/dashboard',
    requireAuth,
    asyncHandler(async (req, res) => {
      await store.syncMatchStatuses();
      const db = await readSnapshot();
      const reporterMap = buildReporterMap(db.students);
      const matchMap = computeAllMatches(db.items);

      const itemDTOs = db.items
        .slice()
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((item) => toItemDTO(item, reporterMap, matchMap));

      const itemDtoMap = new Map(itemDTOs.map((d) => [d.id, d]));

      const stats = {
        totalLost: db.items.filter((i) => i.type === 'lost' && i.status !== 'Returned').length,
        totalFound: db.items.filter((i) => i.type === 'found' && i.status !== 'Returned').length,
        possibleMatches: db.items.filter((i) => i.status === 'Possible Match').length,
        returnedItems: db.items.filter((i) => i.status === 'Returned').length,
        myReports: db.items.filter((i) => i.reporterId === req.auth!.userId).length,
        unreadMessages: db.messages.filter((m) => m.recipientId === req.auth!.userId && !m.read).length,
      };

      const userMatches: Array<{ sourceItem: ItemDTO; candidates: ReturnType<typeof buildMatchCandidates> }> = [];
      for (const dto of itemDTOs) {
        if (dto.reporterId === req.auth!.userId && dto.status === 'Possible Match') {
          const candidates = buildMatchCandidates(dto.id, matchMap, itemDtoMap);
          if (candidates.length > 0) {
            userMatches.push({ sourceItem: dto, candidates });
          }
        }
      }

      const highlightedMatches: Array<{ lostItem: ItemDTO; foundItem: ItemDTO; score: number; reasons: string[] }> = [];
      const seenPairs = new Set<string>();
      for (const item of db.items) {
        if (item.type !== 'lost' || item.status === 'Returned') continue;
        const list = matchMap.get(item.id) ?? [];
        if (list.length === 0) continue;
        const top = list[0];
        const pairKey = `${item.id}:${top.matchedId}`;
        if (seenPairs.has(pairKey)) continue;
        seenPairs.add(pairKey);
        const lostDto = itemDtoMap.get(item.id);
        const foundDto = itemDtoMap.get(top.matchedId);
        if (lostDto && foundDto) {
          highlightedMatches.push({
            lostItem: lostDto,
            foundItem: foundDto,
            score: top.score,
            reasons: top.reasons,
          });
        }
      }

      highlightedMatches.sort((a, b) => b.score - a.score);

      res.json({
        stats,
        recentItems: itemDTOs.slice(0, 6),
        userMatches,
        highlightedMatches: highlightedMatches.slice(0, 4),
      });
    }),
  );

  // ---------- Items CRUD & Search ----------

  app.get(
    '/api/items',
    requireAuth,
    asyncHandler(async (req, res) => {
      await store.syncMatchStatuses();
      const db = await readSnapshot();
      const reporterMap = buildReporterMap(db.students);
      const matchMap = computeAllMatches(db.items);

      const q = isSafeString(req.query.q, 120).toLowerCase();
      const category = isSafeString(req.query.category, 40);
      const location = isSafeString(req.query.location, 80).toLowerCase();
      const status = isSafeString(req.query.status, 40);
      const type = isSafeString(req.query.type, 20);
      const dateFrom = isSafeString(req.query.dateFrom, 20);
      const dateTo = isSafeString(req.query.dateTo, 20);
      const mine = req.query.mine === 'true';

      let items = db.items.map((item) => toItemDTO(item, reporterMap, matchMap));

      if (mine) items = items.filter((i) => i.reporterId === req.auth!.userId);
      if (type === 'lost' || type === 'found') items = items.filter((i) => i.type === type);
      if (category && category !== 'All') items = items.filter((i) => i.category === category);
      if (location && location !== 'all') items = items.filter((i) => i.location.toLowerCase().includes(location));
      if (status && status !== 'All') items = items.filter((i) => i.status === status);
      if (dateFrom) items = items.filter((i) => i.eventDate >= dateFrom);
      if (dateTo) items = items.filter((i) => i.eventDate <= dateTo);
      if (q) {
        items = items.filter(
          (i) =>
            i.title.toLowerCase().includes(q) ||
            i.description.toLowerCase().includes(q) ||
            i.category.toLowerCase().includes(q) ||
            i.location.toLowerCase().includes(q) ||
            i.reporter.fullName.toLowerCase().includes(q),
        );
      }

      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      res.json({ items });
    }),
  );

  app.get(
    '/api/items/:id',
    requireAuth,
    asyncHandler(async (req, res) => {
      await store.syncMatchStatuses();
      const db = await readSnapshot();
      const item = db.items.find((i) => i.id === req.params.id);
      if (!item) {
        res.status(404).json({ error: 'Item report not found.' });
        return;
      }

      const reporterMap = buildReporterMap(db.students);
      const matchMap = computeAllMatches(db.items);
      const itemDTOs = db.items.map((i) => toItemDTO(i, reporterMap, matchMap));
      const dtoMap = new Map(itemDTOs.map((d) => [d.id, d]));
      const dto = dtoMap.get(item.id)!;
      const possibleMatches = buildMatchCandidates(item.id, matchMap, dtoMap);

      const isOwnerOrAdmin = req.auth!.role === 'admin' || req.auth!.userId === item.reporterId;
      const relatedClaims = db.claims
        .filter((c) => c.itemId === item.id)
        .filter((c) => isOwnerOrAdmin || c.claimantId === req.auth!.userId)
        .map((c) => {
          const claimant = reporterMap.get(c.claimantId);
          return {
            ...c,
            claimantName: claimant?.fullName ?? 'Campus Student',
            claimantDepartment: claimant?.department ?? '',
          };
        });

      res.json({
        item: dto,
        possibleMatches,
        claims: relatedClaims,
        claimCount: db.claims.filter((c) => c.itemId === item.id).length,
        canManage: isOwnerOrAdmin,
      });
    }),
  );

  app.post(
    '/api/items',
    requireAuth,
    asyncHandler(async (req, res) => {
      const type: ReportType = req.body?.type === 'found' ? 'found' : 'lost';
      const title = isSafeString(req.body?.title, 120);
      const category = isSafeString(req.body?.category, 40) as ItemCategory;
      const description = isSafeString(req.body?.description, 1000);
      const location = isSafeString(req.body?.location, 100);
      const eventDate = isSafeString(req.body?.eventDate, 20);
      const imagePath = isValidImagePath(req.body?.imagePath);

      if (title.length < 3) {
        res.status(400).json({ error: 'Please enter a descriptive item name (at least 3 characters).' });
        return;
      }
      if (!ITEM_CATEGORIES.includes(category)) {
        res.status(400).json({ error: 'Please choose a valid category.' });
        return;
      }
      if (description.length < 8) {
        res.status(400).json({ error: 'Please include a short description (at least 8 characters).' });
        return;
      }
      if (location.length < 2) {
        res.status(400).json({ error: 'Please specify the campus location.' });
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
        res.status(400).json({ error: 'Please select a valid date.' });
        return;
      }
      if (imagePath === null) {
        res.status(400).json({ error: 'Invalid image path supplied.' });
        return;
      }

      const now = new Date().toISOString();
      const item: ItemRecord = {
        id: generateId('itm'),
        reporterId: req.auth!.userId,
        type,
        title,
        category,
        description,
        location,
        eventDate,
        imagePath,
        status: type === 'lost' ? 'Lost' : 'Found',
        createdAt: now,
        updatedAt: now,
      };

      await store.insertItem(item);
      const db = await readSnapshot();
      const reporterMap = buildReporterMap(db.students);
      const matchMap = computeAllMatches(db.items);
      const itemDTOs = db.items.map((i) => toItemDTO(i, reporterMap, matchMap));
      const dtoMap = new Map(itemDTOs.map((d) => [d.id, d]));

      res.status(201).json({
        item: dtoMap.get(item.id),
        possibleMatches: buildMatchCandidates(item.id, matchMap, dtoMap),
      });
    }),
  );

  app.put(
    '/api/items/:id',
    requireAuth,
    asyncHandler(async (req, res) => {
      const items = await store.listItems();
      const item = items.find((i) => i.id === req.params.id);
      if (!item) {
        res.status(404).json({ error: 'Item report not found.' });
        return;
      }
      if (req.auth!.role !== 'admin' && item.reporterId !== req.auth!.userId) {
        res.status(403).json({ error: 'You can only edit your own reports.' });
        return;
      }

      if (req.body?.title !== undefined) {
        const title = isSafeString(req.body.title, 120);
        if (title.length < 3) {
          res.status(400).json({ error: 'Item name must be at least 3 characters.' });
          return;
        }
        item.title = title;
      }
      if (req.body?.category !== undefined) {
        const cat = isSafeString(req.body.category, 40) as ItemCategory;
        if (!ITEM_CATEGORIES.includes(cat)) {
          res.status(400).json({ error: 'Invalid category.' });
          return;
        }
        item.category = cat;
      }
      if (req.body?.description !== undefined) {
        const desc = isSafeString(req.body.description, 1000);
        if (desc.length < 8) {
          res.status(400).json({ error: 'Description must be at least 8 characters.' });
          return;
        }
        item.description = desc;
      }
      if (req.body?.location !== undefined) {
        const loc = isSafeString(req.body.location, 100);
        if (loc.length < 2) {
          res.status(400).json({ error: 'Location is required.' });
          return;
        }
        item.location = loc;
      }
      if (req.body?.eventDate !== undefined) {
        const date = isSafeString(req.body.eventDate, 20);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          res.status(400).json({ error: 'Valid date required.' });
          return;
        }
        item.eventDate = date;
      }
      if (req.body?.imagePath !== undefined) {
        const img = isValidImagePath(req.body.imagePath);
        if (img === null) {
          res.status(400).json({ error: 'Invalid image path.' });
          return;
        }
        item.imagePath = img;
      }
      if (req.body?.status !== undefined) {
        const st = isSafeString(req.body.status, 30) as ItemStatus;
        if (!ITEM_STATUSES.includes(st)) {
          res.status(400).json({ error: 'Invalid status.' });
          return;
        }
        item.status = st;
      }

      item.updatedAt = new Date().toISOString();
      await store.updateItem(item, true);

      const db = await readSnapshot();
      const updated = db.items.find((i) => i.id === item.id) ?? item;
      const reporterMap = buildReporterMap(db.students);
      const matchMap = computeAllMatches(db.items);
      res.json({ item: toItemDTO(updated, reporterMap, matchMap) });
    }),
  );

  app.delete(
    '/api/items/:id',
    requireAuth,
    asyncHandler(async (req, res) => {
      const items = await store.listItems();
      const item = items.find((i) => i.id === req.params.id);
      if (!item) {
        res.status(404).json({ error: 'Item report not found.' });
        return;
      }
      if (req.auth!.role !== 'admin' && item.reporterId !== req.auth!.userId) {
        res.status(403).json({ error: 'You can only delete your own reports.' });
        return;
      }

      await store.deleteItemCascade(item.id);
      res.json({ ok: true });
    }),
  );

  // ---------- Two-Way Chatbox, Messages & Claims ----------

  app.post(
    '/api/items/:id/messages',
    requireAuth,
    asyncHandler(async (req, res) => {
      const db = await readSnapshot();
      const item = db.items.find((i) => i.id === req.params.id);
      if (!item) {
        res.status(404).json({ error: 'Item report not found.' });
        return;
      }

      const requestedRecipient = isSafeString(req.body?.recipientId, 80);
      let recipientId = '';

      if (req.auth!.userId === item.reporterId) {
        if (!requestedRecipient || requestedRecipient === req.auth!.userId) {
          res.status(400).json({ error: 'Please select a valid conversation partner to reply to.' });
          return;
        }
        const hasThread = db.messages.some(
          (m) =>
            m.itemId === item.id &&
            ((m.senderId === requestedRecipient && m.recipientId === req.auth!.userId) ||
              (m.senderId === req.auth!.userId && m.recipientId === requestedRecipient)),
        );
        const hasClaim = db.claims.some(
          (c) => c.itemId === item.id && c.claimantId === requestedRecipient,
        );
        if (!hasThread && !hasClaim) {
          res.status(403).json({ error: 'You can only reply to students who messaged or claimed this report.' });
          return;
        }
        recipientId = requestedRecipient;
      } else if (req.auth!.role === 'admin' && requestedRecipient && requestedRecipient !== req.auth!.userId) {
        const existsUser =
          requestedRecipient === item.reporterId ||
          db.students.some((s) => s.id === requestedRecipient);
        if (!existsUser) {
          res.status(400).json({ error: 'Recipient account not found.' });
          return;
        }
        recipientId = requestedRecipient;
      } else {
        recipientId = item.reporterId;
        if (recipientId === req.auth!.userId) {
          res.status(400).json({ error: 'You cannot send a message to yourself.' });
          return;
        }
      }

      const subject = isSafeString(req.body?.subject, 120) || `Chat: ${item.title}`;
      const body = isSafeString(req.body?.body, 1500);
      if (body.length < 1) {
        res.status(400).json({ error: 'Please type a message before sending.' });
        return;
      }

      const msg = {
        id: generateId('msg'),
        itemId: item.id,
        senderId: req.auth!.userId,
        recipientId,
        subject,
        body,
        read: false,
        createdAt: new Date().toISOString(),
      };

      await store.insertMessage(msg);
      const reporterMap = buildReporterMap(db.students);
      res.status(201).json({
        message: {
          ...msg,
          itemTitle: item.title,
          senderName: reporterMap.get(msg.senderId)?.fullName ?? 'Campus Student',
          recipientName: reporterMap.get(msg.recipientId)?.fullName ?? 'Campus Student',
        },
      });
    }),
  );

  app.get(
    '/api/chats/threads',
    requireAuth,
    asyncHandler(async (req, res) => {
      const db = await readSnapshot();
      const reporterMap = buildReporterMap(db.students);
      const itemMap = new Map(db.items.map((i) => [i.id, i]));
      const me = req.auth!.userId;
      const isAdmin = req.auth!.role === 'admin';

      const threadMap = new Map<
        string,
        {
          threadKey: string;
          itemId: string;
          itemTitle: string;
          itemType: ReportType;
          itemStatus: ItemStatus;
          itemLocation: string;
          itemImagePath: string;
          partnerId: string;
          partnerName: string;
          partnerDepartment: string;
          lastMessage: string;
          lastSenderId: string;
          lastTimestamp: string;
          unreadCount: number;
          messageCount: number;
        }
      >();

      for (const m of db.messages) {
        if (!isAdmin && m.senderId !== me && m.recipientId !== me) continue;
        const item = itemMap.get(m.itemId);
        if (!item) continue;

        let partnerId = '';
        if (m.senderId === me) partnerId = m.recipientId;
        else if (m.recipientId === me) partnerId = m.senderId;
        else partnerId = m.senderId === item.reporterId ? m.recipientId : m.senderId;

        const key = `${m.itemId}::${partnerId}`;
        const existing = threadMap.get(key);
        const partner = reporterMap.get(partnerId);
        const isUnreadForMe = m.recipientId === me && !m.read;

        if (!existing) {
          threadMap.set(key, {
            threadKey: key,
            itemId: item.id,
            itemTitle: item.title,
            itemType: item.type,
            itemStatus: item.status,
            itemLocation: item.location,
            itemImagePath: item.imagePath,
            partnerId,
            partnerName: partner?.fullName ?? 'Campus Student',
            partnerDepartment: partner?.department ?? 'Student Body',
            lastMessage: m.body,
            lastSenderId: m.senderId,
            lastTimestamp: m.createdAt,
            unreadCount: isUnreadForMe ? 1 : 0,
            messageCount: 1,
          });
        } else {
          existing.messageCount += 1;
          if (isUnreadForMe) existing.unreadCount += 1;
          if (m.createdAt >= existing.lastTimestamp) {
            existing.lastMessage = m.body;
            existing.lastSenderId = m.senderId;
            existing.lastTimestamp = m.createdAt;
          }
        }
      }

      const threads = [...threadMap.values()].sort((a, b) =>
        b.lastTimestamp.localeCompare(a.lastTimestamp),
      );
      res.json({ threads });
    }),
  );

  app.get(
    '/api/items/:id/chat',
    requireAuth,
    asyncHandler(async (req, res) => {
      const db = await readSnapshot();
      const item = db.items.find((i) => i.id === req.params.id);
      if (!item) {
        res.status(404).json({ error: 'Item report not found.' });
        return;
      }

      const me = req.auth!.userId;
      const isAdmin = req.auth!.role === 'admin';
      const rawPartner = isSafeString(req.query.partnerId, 80);
      const partnerId = rawPartner || (me !== item.reporterId ? item.reporterId : '');

      if (!partnerId) {
        res.json({ messages: [], partner: null, unreadTotal: 0 });
        return;
      }

      const reporterMap = buildReporterMap(db.students);
      const toMarkRead: string[] = [];

      const threadMessages = db.messages
        .filter((m) => {
          if (m.itemId !== item.id) return false;
          if (isAdmin && me !== item.reporterId && me !== partnerId) {
            return m.senderId === partnerId || m.recipientId === partnerId;
          }
          return (
            (m.senderId === me && m.recipientId === partnerId) ||
            (m.senderId === partnerId && m.recipientId === me)
          );
        })
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((m) => {
          if (m.recipientId === me && !m.read) {
            toMarkRead.push(m.id);
          }
          return {
            ...m,
            itemTitle: item.title,
            senderName: reporterMap.get(m.senderId)?.fullName ?? 'Campus Student',
            recipientName: reporterMap.get(m.recipientId)?.fullName ?? 'Campus Student',
          };
        });

      if (toMarkRead.length > 0) {
        await store.markMessagesRead(toMarkRead);
      }

      const partner = reporterMap.get(partnerId) ?? {
        id: partnerId,
        fullName: 'Campus Student',
        department: 'Student Body',
        studentCode: 'STU',
      };

      const remainingUnread = db.messages.filter(
        (m) => m.recipientId === me && !m.read && !toMarkRead.includes(m.id),
      ).length;

      res.json({
        messages: threadMessages,
        partner,
        unreadTotal: remainingUnread,
      });
    }),
  );

  app.get(
    '/api/messages',
    requireAuth,
    asyncHandler(async (req, res) => {
      const db = await readSnapshot();
      const reporterMap = buildReporterMap(db.students);
      const itemTitleMap = new Map(db.items.map((i) => [i.id, i.title]));
      const isAdmin = req.auth!.role === 'admin';

      const messages = db.messages
        .filter((m) => isAdmin || m.senderId === req.auth!.userId || m.recipientId === req.auth!.userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((m) => ({
          ...m,
          itemTitle: itemTitleMap.get(m.itemId) ?? 'Campus Report',
          senderName: reporterMap.get(m.senderId)?.fullName ?? 'Campus Student',
          recipientName: reporterMap.get(m.recipientId)?.fullName ?? 'Campus Student',
        }));

      res.json({ messages });
    }),
  );

  app.patch(
    '/api/messages/:id/read',
    requireAuth,
    asyncHandler(async (req, res) => {
      const messages = await store.listMessages();
      const msg = messages.find((m) => m.id === req.params.id);
      if (!msg) {
        res.status(404).json({ error: 'Message not found.' });
        return;
      }
      if (req.auth!.role !== 'admin' && msg.recipientId !== req.auth!.userId) {
        res.status(403).json({ error: 'Not allowed to update this message.' });
        return;
      }
      await store.markMessagesRead([msg.id]);
      res.json({ ok: true });
    }),
  );

  app.post(
    '/api/items/:id/claims',
    requireAuth,
    asyncHandler(async (req, res) => {
      const items = await store.listItems();
      const item = items.find((i) => i.id === req.params.id);
      if (!item) {
        res.status(404).json({ error: 'Item report not found.' });
        return;
      }
      if (item.status === 'Returned') {
        res.status(400).json({ error: 'This item has already been marked as returned.' });
        return;
      }
      if (item.reporterId === req.auth!.userId) {
        res.status(400).json({ error: 'You cannot submit a verification claim on your own report.' });
        return;
      }

      const verificationDetails = isSafeString(req.body?.verificationDetails, 1200);
      if (verificationDetails.length < 15) {
        res.status(400).json({
          error: 'Please share specific identifying details (at least 15 characters) so ownership can be verified.',
        });
        return;
      }

      const now = new Date().toISOString();
      const claim = {
        id: generateId('clm'),
        itemId: item.id,
        claimantId: req.auth!.userId,
        verificationDetails,
        status: 'pending' as const,
        adminNote: '',
        createdAt: now,
        updatedAt: now,
      };

      await store.insertClaim(claim);
      res.status(201).json({ claim });
    }),
  );

  // ---------- Admin Routes ----------

  app.get(
    '/api/admin/overview',
    requireAdmin,
    asyncHandler(async (_req, res) => {
      await store.syncMatchStatuses();
      const db = await readSnapshot();
      const reporterMap = buildReporterMap(db.students);
      const matchMap = computeAllMatches(db.items);

      const items = db.items
        .slice()
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((i) => toItemDTO(i, reporterMap, matchMap));

      const students = db.students.map((s) => ({
        id: s.id,
        studentId: s.studentId,
        fullName: s.fullName,
        email: s.email,
        department: s.department,
        role: s.role,
        active: s.active,
        isDemo: Boolean(s.isDemo),
        reportCount: db.items.filter((i) => i.reporterId === s.id).length,
        createdAt: s.createdAt,
      }));

      const itemMap = new Map(db.items.map((i) => [i.id, i]));
      const claims = db.claims
        .slice()
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((c) => {
          const itm = itemMap.get(c.itemId);
          const claimant = reporterMap.get(c.claimantId);
          return {
            ...c,
            itemTitle: itm?.title ?? 'Removed Item',
            itemType: itm?.type ?? 'found',
            itemStatus: itm?.status ?? 'Found',
            claimantName: claimant?.fullName ?? 'Campus Student',
            claimantCode: claimant?.studentCode ?? '',
          };
        });

      res.json({
        stats: {
          totalReports: db.items.length,
          totalStudents: db.students.length,
          pendingClaims: db.claims.filter((c) => c.status === 'pending').length,
          possibleMatches: db.items.filter((i) => i.status === 'Possible Match').length,
          returnedItems: db.items.filter((i) => i.status === 'Returned').length,
        },
        items,
        students,
        claims,
      });
    }),
  );

  app.patch(
    '/api/admin/items/:id/status',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const status = isSafeString(req.body?.status, 30) as ItemStatus;
      if (!ITEM_STATUSES.includes(status)) {
        res.status(400).json({ error: 'Invalid status value.' });
        return;
      }

      const items = await store.listItems();
      const item = items.find((i) => i.id === req.params.id);
      if (!item) {
        res.status(404).json({ error: 'Item report not found.' });
        return;
      }

      item.status = status;
      item.updatedAt = new Date().toISOString();
      await store.updateItem(item, status !== 'Returned');

      const db = await readSnapshot();
      const updated = db.items.find((i) => i.id === item.id) ?? item;
      const reporterMap = buildReporterMap(db.students);
      const matchMap = computeAllMatches(db.items);
      res.json({ item: toItemDTO(updated, reporterMap, matchMap) });
    }),
  );

  app.patch(
    '/api/admin/claims/:id',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const status = isSafeString(req.body?.status, 20);
      const adminNote = isSafeString(req.body?.adminNote, 400);
      if (status !== 'approved' && status !== 'rejected' && status !== 'pending') {
        res.status(400).json({ error: 'Claim status must be pending, approved, or rejected.' });
        return;
      }

      const claims = await store.listClaims();
      const claim = claims.find((c) => c.id === req.params.id);
      if (!claim) {
        res.status(404).json({ error: 'Claim not found.' });
        return;
      }

      claim.status = status;
      claim.adminNote = adminNote;
      claim.updatedAt = new Date().toISOString();
      await store.updateClaim(claim);

      if (status === 'approved') {
        const items = await store.listItems();
        const item = items.find((i) => i.id === claim.itemId);
        if (item) {
          item.status = 'Returned';
          item.updatedAt = new Date().toISOString();
          await store.updateItem(item, false);
        }
        await store.rejectOtherPendingClaims(
          claim.itemId,
          claim.id,
          'Another ownership claim was verified and approved.',
        );
      }

      await store.syncMatchStatuses();
      res.json({ claim });
    }),
  );

  app.patch(
    '/api/admin/students/:id',
    requireAdmin,
    asyncHandler(async (req, res) => {
      if (typeof req.body?.active !== 'boolean') {
        res.status(400).json({ error: 'Active flag must be a boolean.' });
        return;
      }
      const updated = await store.setStudentActive(req.params.id, req.body.active);
      if (!updated) {
        res.status(404).json({ error: 'Student account not found.' });
        return;
      }
      res.json({ student: { id: updated.id, active: updated.active } });
    }),
  );

  app.delete(
    '/api/admin/items/:id',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const deleted = await store.deleteItemCascade(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: 'Item report not found.' });
        return;
      }
      res.json({ ok: true });
    }),
  );

  // Explicit 405 instead of 404 when auth POST endpoints are opened via GET in a browser
  app.all(['/api/auth/login', '/api/auth/register', '/api/auth/admin-login', '/api/auth/logout'], (_req, res) => {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed. Use POST for this authentication endpoint.' });
  });

  // Fallback for unknown API routes
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Return clean JSON errors for oversized uploads or malformed JSON bodies
  app.use(
    (
      err: { type?: string; status?: number; message?: string },
      _req: Request,
      res: Response,
      next: NextFunction,
    ) => {
      if (res.headersSent) {
        next(err);
        return;
      }
      if (err?.type === 'entity.too.large' || err?.status === 413) {
        res.status(413).json({ error: 'Image is too large. Please upload a JPEG, PNG, or WebP under 4 MB.' });
        return;
      }
      if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
        res.status(400).json({ error: 'Invalid JSON request payload.' });
        return;
      }
      console.error('Unhandled middleware error:', err?.message || 'Unknown error');
      res.status(500).json({ error: 'An unexpected server error occurred.' });
    },
  );

  return app;
}
