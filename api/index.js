// server/app.ts
import crypto2 from "crypto";
import dotenv from "dotenv";
import express from "express";
import path3 from "path";

// server/db.ts
import crypto from "crypto";
import fs from "fs";
import path from "path";

// server/matching.ts
var STOP_WORDS = /* @__PURE__ */ new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "near",
  "lost",
  "found",
  "item",
  "my",
  "a",
  "an",
  "in",
  "on",
  "at",
  "of",
  "to",
  "or",
  "by",
  "is",
  "left",
  "missing"
]);
function tokenize(text) {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}
function daysBetween(dateA, dateB) {
  const a = new Date(dateA).getTime();
  const b = new Date(dateB).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 999;
  return Math.abs(Math.round((a - b) / (1e3 * 60 * 60 * 24)));
}
function evaluateMatchPair(lost, found) {
  if (lost.type !== "lost" || found.type !== "found") return null;
  if (lost.status === "Returned" || found.status === "Returned") return null;
  let score = 0;
  const reasons = [];
  if (lost.category === found.category) {
    score += 40;
    reasons.push(`Same category (${lost.category})`);
  }
  const lostTitleTokens = new Set(tokenize(lost.title));
  const foundTitleTokens = new Set(tokenize(found.title));
  const lostDescTokens = new Set(tokenize(lost.description));
  const foundDescTokens = new Set(tokenize(found.description));
  const sharedTitle = [];
  for (const token of lostTitleTokens) {
    if (foundTitleTokens.has(token)) {
      sharedTitle.push(token);
    }
  }
  const sharedDesc = [];
  for (const token of lostDescTokens) {
    if (foundDescTokens.has(token) && !sharedTitle.includes(token)) {
      sharedDesc.push(token);
    }
  }
  if (sharedTitle.length > 0) {
    const titleScore = Math.min(35, sharedTitle.length * 18);
    score += titleScore;
    reasons.push(`Matching item keywords (${sharedTitle.slice(0, 3).join(", ")})`);
  } else if (sharedDesc.length > 0) {
    const descScore = Math.min(20, sharedDesc.length * 7);
    score += descScore;
    reasons.push(`Similar description details (${sharedDesc.slice(0, 3).join(", ")})`);
  }
  const lostLoc = lost.location.toLowerCase().trim();
  const foundLoc = found.location.toLowerCase().trim();
  if (lostLoc === foundLoc || lostLoc.includes(foundLoc) || foundLoc.includes(lostLoc)) {
    score += 20;
    reasons.push(`Same campus area (${lost.location})`);
  } else {
    const lostLocTokens = new Set(tokenize(lostLoc));
    const foundLocTokens = new Set(tokenize(foundLoc));
    const sharedLoc = [...lostLocTokens].filter((t) => foundLocTokens.has(t));
    if (sharedLoc.length > 0) {
      score += 12;
      reasons.push(`Nearby building (${sharedLoc.join(", ")})`);
    }
  }
  const dayDiff = daysBetween(lost.eventDate, found.eventDate);
  if (dayDiff <= 7) {
    score += 5;
    reasons.push(`Reported within ${dayDiff === 0 ? "the same day" : `${dayDiff} days`}`);
  }
  if (score < 45) return null;
  return {
    itemAId: lost.id,
    itemBId: found.id,
    score: Math.min(98, score),
    reasons
  };
}
function computeAllMatches(items) {
  const matchMap = /* @__PURE__ */ new Map();
  const lostItems = items.filter((i) => i.type === "lost" && i.status !== "Returned");
  const foundItems = items.filter((i) => i.type === "found" && i.status !== "Returned");
  for (const lost of lostItems) {
    for (const found of foundItems) {
      const result = evaluateMatchPair(lost, found);
      if (!result) continue;
      const listA = matchMap.get(lost.id) ?? [];
      listA.push({ matchedId: found.id, score: result.score, reasons: result.reasons });
      matchMap.set(lost.id, listA);
      const listB = matchMap.get(found.id) ?? [];
      listB.push({ matchedId: lost.id, score: result.score, reasons: result.reasons });
      matchMap.set(found.id, listB);
    }
  }
  for (const [, list] of matchMap) {
    list.sort((a, b) => b.score - a.score);
  }
  return matchMap;
}
function buildMatchCandidates(itemId, matchMap, itemDtoMap) {
  const raw = matchMap.get(itemId) ?? [];
  const results = [];
  for (const entry of raw) {
    const matchedItem = itemDtoMap.get(entry.matchedId);
    if (!matchedItem) continue;
    results.push({
      matchedItemId: entry.matchedId,
      score: entry.score,
      reasons: entry.reasons,
      matchedItem
    });
  }
  return results;
}

// server/db.ts
var IS_VERCEL = process.env.VERCEL === "1";
var DATA_DIR = IS_VERCEL ? path.resolve("/tmp", "campusfind-data") : path.resolve(process.cwd(), "data");
var DB_PATH = path.resolve(DATA_DIR, "campusfind.json");
var UPLOADS_DIR = IS_VERCEL ? path.resolve("/tmp", "campusfind-uploads") : path.resolve(process.cwd(), "uploads");
function ensureDirectories() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  try {
    const actual = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, "hex");
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
function generateId(prefix) {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}
function buildSeedDatabase() {
  return {
    students: [],
    items: [],
    messages: [],
    claims: [],
    sessions: [],
    admin: {
      claimed: false,
      passwordHash: "",
      fullName: "CampusFind Administrator",
      email: "admin@campus.edu",
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    }
  };
}
var cachedDb = null;
function loadDb() {
  ensureDirectories();
  if (cachedDb) return cachedDb;
  if (!fs.existsSync(DB_PATH)) {
    cachedDb = buildSeedDatabase();
    saveDb(cachedDb);
    return cachedDb;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.students) || !Array.isArray(parsed.items)) {
      throw new Error("Malformed DB file");
    }
    if (!Array.isArray(parsed.messages)) parsed.messages = [];
    if (!Array.isArray(parsed.claims)) parsed.claims = [];
    if (!Array.isArray(parsed.sessions)) parsed.sessions = [];
    if (!parsed.admin) {
      parsed.admin = {
        claimed: false,
        passwordHash: "",
        fullName: "CampusFind Administrator",
        email: "admin@campus.edu",
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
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
function saveDb(db) {
  ensureDirectories();
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), "utf-8");
  fs.renameSync(tmpPath, DB_PATH);
  cachedDb = db;
}
function syncItemMatchStatuses(db) {
  const matchMap = computeAllMatches(db.items);
  for (const item of db.items) {
    if (item.status === "Returned") continue;
    const hasMatch = (matchMap.get(item.id)?.length ?? 0) > 0;
    if (hasMatch) {
      item.status = "Possible Match";
    } else {
      item.status = item.type === "lost" ? "Lost" : "Found";
    }
  }
}

// server/store.ts
import { Binary, MongoClient } from "mongodb";
import fs2 from "fs";
import path2 from "path";
var ADMIN_DOC_ID = "admin_config";
var mongoClient = null;
var mongoDb = null;
var connectingPromise = null;
function getMongoUri() {
  const raw = (process.env.MONGODB_URI || "").trim();
  if (raw.startsWith('"') && raw.endsWith('"') || raw.startsWith("'") && raw.endsWith("'")) {
    return raw.slice(1, -1).trim();
  }
  return raw;
}
function getMongoDbName() {
  return (process.env.MONGODB_DB_NAME || "campusfind").trim() || "campusfind";
}
function isMongoConfigured() {
  const uri = getMongoUri();
  return uri.startsWith("mongodb://") || uri.startsWith("mongodb+srv://");
}
var lastMongoIssue = null;
function classifyMongoError(err) {
  const e = err;
  const msg = String(e?.message || "");
  const name = String(e?.name || "");
  if (name === "MongoParseError" || /invalid scheme|connection string/i.test(msg)) {
    return "invalid_uri";
  }
  if (e?.code === 8e3 || e?.code === 18 || /authentication failed|bad auth/i.test(msg)) {
    return "auth_failed";
  }
  if (/ENOTFOUND|querySrv|EAI_AGAIN|ECONNREFUSED/i.test(msg)) {
    return "dns_error";
  }
  if (/whitelist|IP|SSL|TLS|alert internal error|alert number 80|timed out|selection timed out/i.test(msg)) {
    return "network_blocked";
  }
  return "connection_failed";
}
function getLastMongoIssue() {
  return lastMongoIssue;
}
function getMongoIssueHint(code) {
  switch (code) {
    case "invalid_uri":
      return "MONGODB_URI format is invalid. Use your full mongodb+srv:// connection string with no extra quotes or spaces.";
    case "auth_failed":
      return "MongoDB authentication failed. Verify the database username and password in MONGODB_URI (URL-encode special characters in the password).";
    case "dns_error":
      return "MongoDB cluster hostname could not be resolved. Double-check the cluster address in MONGODB_URI.";
    case "network_blocked":
      return "MongoDB Atlas blocked or timed out the connection. In MongoDB Atlas \u2192 Network Access, allow 0.0.0.0/0 (or your host IP) and retry.";
    default:
      return "Database connection unavailable. Please verify MONGODB_URI and MongoDB Atlas Network Access.";
  }
}
async function getMongoDb() {
  if (mongoDb) return mongoDb;
  if (connectingPromise) return connectingPromise;
  const uri = getMongoUri();
  if (!uri) {
    throw new Error("MONGODB_URI is not configured.");
  }
  connectingPromise = (async () => {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8e3
    });
    await client.connect();
    const db = client.db(getMongoDbName());
    await Promise.all([
      db.collection("students").createIndex({ id: 1 }, { unique: true }),
      db.collection("students").createIndex({ email: 1 }, { unique: true }),
      db.collection("students").createIndex({ studentId: 1 }, { unique: true }),
      db.collection("items").createIndex({ id: 1 }, { unique: true }),
      db.collection("items").createIndex({ reporterId: 1 }),
      db.collection("items").createIndex({ createdAt: -1 }),
      db.collection("messages").createIndex({ id: 1 }, { unique: true }),
      db.collection("messages").createIndex({ itemId: 1, createdAt: 1 }),
      db.collection("messages").createIndex({ recipientId: 1, read: 1 }),
      db.collection("claims").createIndex({ id: 1 }, { unique: true }),
      db.collection("claims").createIndex({ itemId: 1 }),
      db.collection("sessions").createIndex({ token: 1 }, { unique: true }),
      db.collection("sessions").createIndex({ expiresAt: 1 }),
      db.collection("uploads").createIndex({ filename: 1 }, { unique: true })
    ]);
    mongoClient = client;
    mongoDb = db;
    lastMongoIssue = null;
    return db;
  })().catch((err) => {
    connectingPromise = null;
    lastMongoIssue = classifyMongoError(err);
    console.error("MongoDB connection error:", lastMongoIssue);
    throw new Error("Database connection unavailable.");
  });
  return connectingPromise;
}
async function pingDatabase() {
  if (!isMongoConfigured()) return "local";
  const db = await getMongoDb();
  await db.command({ ping: 1 });
  return "mongodb";
}
function stripMongoId(doc) {
  const { _id: _ignored, ...rest } = doc;
  return rest;
}
var DEFAULT_ADMIN = {
  claimed: false,
  passwordHash: "",
  fullName: "CampusFind Administrator",
  email: "admin@campus.edu",
  updatedAt: (/* @__PURE__ */ new Date()).toISOString()
};
async function readSnapshot() {
  if (!isMongoConfigured()) {
    return loadDb();
  }
  const db = await getMongoDb();
  const [students, items, messages, claims, sessions, adminDoc] = await Promise.all([
    db.collection("students").find({}).toArray(),
    db.collection("items").find({}).toArray(),
    db.collection("messages").find({}).toArray(),
    db.collection("claims").find({}).toArray(),
    db.collection("sessions").find({}).toArray(),
    db.collection("settings").findOne({ _id: ADMIN_DOC_ID })
  ]);
  return {
    students: students.map((s) => stripMongoId(s)),
    items: items.map((i) => stripMongoId(i)),
    messages: messages.map((m) => stripMongoId(m)),
    claims: claims.map((c) => stripMongoId(c)),
    sessions: sessions.map((s) => stripMongoId(s)),
    admin: adminDoc ? {
      claimed: Boolean(adminDoc.claimed),
      passwordHash: String(adminDoc.passwordHash || ""),
      fullName: String(adminDoc.fullName || "CampusFind Administrator"),
      email: String(adminDoc.email || "admin@campus.edu"),
      updatedAt: String(adminDoc.updatedAt || (/* @__PURE__ */ new Date()).toISOString())
    } : { ...DEFAULT_ADMIN }
  };
}
var store = {
  // Students
  async listStudents() {
    if (!isMongoConfigured()) return loadDb().students;
    const db = await getMongoDb();
    const docs = await db.collection("students").find({}).toArray();
    return docs.map((d) => stripMongoId(d));
  },
  async findStudentByEmail(email) {
    const normalized = email.trim().toLowerCase();
    if (!isMongoConfigured()) {
      return loadDb().students.find((s) => s.email.toLowerCase() === normalized) ?? null;
    }
    const db = await getMongoDb();
    const doc = await db.collection("students").findOne({ email: normalized });
    return doc ? stripMongoId(doc) : null;
  },
  async findStudentByStudentId(studentId) {
    const normalized = studentId.trim().toUpperCase();
    if (!isMongoConfigured()) {
      return loadDb().students.find((s) => s.studentId.toUpperCase() === normalized) ?? null;
    }
    const db = await getMongoDb();
    const doc = await db.collection("students").findOne({ studentId: normalized });
    return doc ? stripMongoId(doc) : null;
  },
  async findStudentByIdentifier(identifier) {
    const trimmed = identifier.trim();
    const lower = trimmed.toLowerCase();
    const upper = trimmed.toUpperCase();
    if (!isMongoConfigured()) {
      return loadDb().students.find(
        (s) => s.email.toLowerCase() === lower || s.studentId.toUpperCase() === upper
      ) ?? null;
    }
    const db = await getMongoDb();
    const doc = await db.collection("students").findOne({
      $or: [{ email: lower }, { studentId: upper }]
    });
    return doc ? stripMongoId(doc) : null;
  },
  async insertStudent(student) {
    if (!isMongoConfigured()) {
      const db2 = loadDb();
      db2.students.push(student);
      saveDb(db2);
      return;
    }
    const db = await getMongoDb();
    await db.collection("students").insertOne({ ...student });
  },
  async setStudentActive(id, active) {
    if (!isMongoConfigured()) {
      const db2 = loadDb();
      const s = db2.students.find((x) => x.id === id);
      if (!s) return null;
      s.active = active;
      if (!active) db2.sessions = db2.sessions.filter((sess) => sess.userId !== id);
      saveDb(db2);
      return s;
    }
    const db = await getMongoDb();
    await db.collection("students").updateOne({ id }, { $set: { active } });
    if (!active) {
      await db.collection("sessions").deleteMany({ userId: id });
    }
    const updated = await db.collection("students").findOne({ id });
    return updated ? stripMongoId(updated) : null;
  },
  // Admin settings
  async getAdminConfig() {
    if (!isMongoConfigured()) return loadDb().admin;
    const db = await getMongoDb();
    const doc = await db.collection("settings").findOne({ _id: ADMIN_DOC_ID });
    if (!doc) return { ...DEFAULT_ADMIN };
    return {
      claimed: Boolean(doc.claimed),
      passwordHash: String(doc.passwordHash || ""),
      fullName: String(doc.fullName || "CampusFind Administrator"),
      email: String(doc.email || "admin@campus.edu"),
      updatedAt: String(doc.updatedAt || (/* @__PURE__ */ new Date()).toISOString())
    };
  },
  async saveAdminConfig(config) {
    if (!isMongoConfigured()) {
      const db2 = loadDb();
      db2.admin = { ...config };
      saveDb(db2);
      return;
    }
    const db = await getMongoDb();
    await db.collection("settings").updateOne(
      { _id: ADMIN_DOC_ID },
      { $set: { ...config } },
      { upsert: true }
    );
  },
  // Sessions
  async insertSession(session) {
    if (!isMongoConfigured()) {
      const db2 = loadDb();
      const now = Date.now();
      db2.sessions = db2.sessions.filter((s) => new Date(s.expiresAt).getTime() > now);
      db2.sessions.push(session);
      saveDb(db2);
      return;
    }
    const db = await getMongoDb();
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    await db.collection("sessions").deleteMany({ expiresAt: { $lte: nowIso } });
    await db.collection("sessions").insertOne({ ...session });
  },
  async findSession(token) {
    if (!isMongoConfigured()) {
      return loadDb().sessions.find((s) => s.token === token) ?? null;
    }
    const db = await getMongoDb();
    const doc = await db.collection("sessions").findOne({ token });
    return doc ? stripMongoId(doc) : null;
  },
  async deleteSession(token) {
    if (!isMongoConfigured()) {
      const db2 = loadDb();
      db2.sessions = db2.sessions.filter((s) => s.token !== token);
      saveDb(db2);
      return;
    }
    const db = await getMongoDb();
    await db.collection("sessions").deleteOne({ token });
  },
  // Items
  async listItems() {
    if (!isMongoConfigured()) return loadDb().items;
    const db = await getMongoDb();
    const docs = await db.collection("items").find({}).sort({ createdAt: -1 }).toArray();
    return docs.map((d) => stripMongoId(d));
  },
  async insertItem(item) {
    if (!isMongoConfigured()) {
      const db2 = loadDb();
      db2.items.unshift(item);
      syncItemMatchStatuses(db2);
      saveDb(db2);
      return;
    }
    const db = await getMongoDb();
    await db.collection("items").insertOne({ ...item });
    await this.syncMatchStatuses();
  },
  async updateItem(item, resync = true) {
    if (!isMongoConfigured()) {
      const db2 = loadDb();
      const idx = db2.items.findIndex((i) => i.id === item.id);
      if (idx >= 0) db2.items[idx] = item;
      if (resync) syncItemMatchStatuses(db2);
      saveDb(db2);
      return;
    }
    const db = await getMongoDb();
    await db.collection("items").replaceOne({ id: item.id }, { ...item });
    if (resync) await this.syncMatchStatuses();
  },
  async deleteItemCascade(id) {
    if (!isMongoConfigured()) {
      const db2 = loadDb();
      const existed = db2.items.some((i) => i.id === id);
      if (!existed) return false;
      db2.items = db2.items.filter((i) => i.id !== id);
      db2.messages = db2.messages.filter((m) => m.itemId !== id);
      db2.claims = db2.claims.filter((c) => c.itemId !== id);
      syncItemMatchStatuses(db2);
      saveDb(db2);
      return true;
    }
    const db = await getMongoDb();
    const res = await db.collection("items").deleteOne({ id });
    if (res.deletedCount === 0) return false;
    await Promise.all([
      db.collection("messages").deleteMany({ itemId: id }),
      db.collection("claims").deleteMany({ itemId: id })
    ]);
    await this.syncMatchStatuses();
    return true;
  },
  async syncMatchStatuses() {
    if (!isMongoConfigured()) {
      const db2 = loadDb();
      syncItemMatchStatuses(db2);
      saveDb(db2);
      return;
    }
    const db = await getMongoDb();
    const docs = await db.collection("items").find({}).toArray();
    const items = docs.map((d) => stripMongoId(d));
    const snapshot = {
      students: [],
      items,
      messages: [],
      claims: [],
      sessions: [],
      admin: DEFAULT_ADMIN
    };
    const prevStatuses = new Map(items.map((i) => [i.id, i.status]));
    syncItemMatchStatuses(snapshot);
    const ops = snapshot.items.filter((i) => prevStatuses.get(i.id) !== i.status).map((i) => ({
      updateOne: {
        filter: { id: i.id },
        update: { $set: { status: i.status } }
      }
    }));
    if (ops.length > 0) {
      await db.collection("items").bulkWrite(ops);
    }
  },
  // Messages
  async listMessages() {
    if (!isMongoConfigured()) return loadDb().messages;
    const db = await getMongoDb();
    const docs = await db.collection("messages").find({}).sort({ createdAt: 1 }).toArray();
    return docs.map((d) => stripMongoId(d));
  },
  async insertMessage(msg) {
    if (!isMongoConfigured()) {
      const db2 = loadDb();
      db2.messages.push(msg);
      saveDb(db2);
      return;
    }
    const db = await getMongoDb();
    await db.collection("messages").insertOne({ ...msg });
  },
  async markMessagesRead(ids) {
    if (ids.length === 0) return;
    if (!isMongoConfigured()) {
      const idSet = new Set(ids);
      const db2 = loadDb();
      for (const m of db2.messages) {
        if (idSet.has(m.id)) m.read = true;
      }
      saveDb(db2);
      return;
    }
    const db = await getMongoDb();
    await db.collection("messages").updateMany(
      { id: { $in: ids } },
      { $set: { read: true } }
    );
  },
  // Claims
  async listClaims() {
    if (!isMongoConfigured()) return loadDb().claims;
    const db = await getMongoDb();
    const docs = await db.collection("claims").find({}).sort({ createdAt: -1 }).toArray();
    return docs.map((d) => stripMongoId(d));
  },
  async insertClaim(claim) {
    if (!isMongoConfigured()) {
      const db2 = loadDb();
      db2.claims.unshift(claim);
      saveDb(db2);
      return;
    }
    const db = await getMongoDb();
    await db.collection("claims").insertOne({ ...claim });
  },
  async updateClaim(claim) {
    if (!isMongoConfigured()) {
      const db2 = loadDb();
      const idx = db2.claims.findIndex((c) => c.id === claim.id);
      if (idx >= 0) db2.claims[idx] = claim;
      saveDb(db2);
      return;
    }
    const db = await getMongoDb();
    await db.collection("claims").replaceOne({ id: claim.id }, { ...claim });
  },
  async rejectOtherPendingClaims(itemId, exceptClaimId, note) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (!isMongoConfigured()) {
      const db2 = loadDb();
      for (const other of db2.claims) {
        if (other.itemId === itemId && other.id !== exceptClaimId && other.status === "pending") {
          other.status = "rejected";
          other.adminNote = note;
          other.updatedAt = now;
        }
      }
      saveDb(db2);
      return;
    }
    const db = await getMongoDb();
    await db.collection("claims").updateMany(
      { itemId, id: { $ne: exceptClaimId }, status: "pending" },
      { $set: { status: "rejected", adminNote: note, updatedAt: now } }
    );
  },
  // Image Uploads (MongoDB-persisted in production so photos survive container restarts)
  async saveUpload(filename, mime, buffer) {
    if (!isMongoConfigured()) {
      ensureDirectories();
      const targetPath = path2.resolve(UPLOADS_DIR, filename);
      if (!targetPath.startsWith(UPLOADS_DIR + path2.sep)) {
        throw new Error("Invalid upload destination.");
      }
      fs2.writeFileSync(targetPath, buffer);
      return;
    }
    const db = await getMongoDb();
    await db.collection("uploads").updateOne(
      { filename },
      {
        $set: {
          filename,
          mime,
          data: new Binary(buffer),
          size: buffer.length,
          createdAt: (/* @__PURE__ */ new Date()).toISOString()
        }
      },
      { upsert: true }
    );
  },
  async getUpload(filename) {
    if (!isMongoConfigured()) {
      const resolvedPath = path2.resolve(UPLOADS_DIR, filename);
      if (!resolvedPath.startsWith(UPLOADS_DIR + path2.sep) || !fs2.existsSync(resolvedPath)) {
        return null;
      }
      const ext = path2.extname(filename).toLowerCase();
      const mime = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
      return { mime, buffer: fs2.readFileSync(resolvedPath) };
    }
    const db = await getMongoDb();
    const doc = await db.collection("uploads").findOne({ filename });
    if (!doc || !doc.data) return null;
    const byteLength = doc.data.length();
    const raw = doc.data.buffer;
    return {
      mime: doc.mime,
      buffer: Buffer.from(raw.subarray(0, byteLength))
    };
  }
};

// server/types.ts
var ITEM_CATEGORIES = [
  "ID Card",
  "Books",
  "Electronics",
  "Wallet",
  "Bags",
  "Keys",
  "Other"
];
var ITEM_STATUSES = [
  "Lost",
  "Found",
  "Possible Match",
  "Returned"
];

// server/app.ts
dotenv.config();
var MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
var SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1e3;
var SAFE_UPLOAD_FILE_RE = /^[a-zA-Z0-9_-]+\.(jpg|png|webp)$/;
var SAFE_ASSET_FILE_RE = /^\/src\/assets\/images\/[a-zA-Z0-9_-]+\.(jpg|png|webp)$/;
var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch((err) => {
      const mongoErr = err;
      if (mongoErr?.code === 11e3) {
        if (!res.headersSent) {
          if (mongoErr.keyPattern?.email) {
            res.status(409).json({ error: "An account with this college email already exists." });
          } else if (mongoErr.keyPattern?.studentId) {
            res.status(409).json({ error: "An account with this Student ID is already registered." });
          } else {
            res.status(409).json({ error: "A record with that unique value already exists." });
          }
        }
        return;
      }
      if (mongoErr?.message === "Database connection unavailable.") {
        if (!res.headersSent) {
          res.status(503).json({
            error: getMongoIssueHint(getLastMongoIssue())
          });
        }
        return;
      }
      console.error("API error:", err instanceof Error ? err.message : "Unknown error");
      if (!res.headersSent) {
        res.status(500).json({ error: "An unexpected server error occurred. Please try again." });
      }
    });
  };
}
function getEnvAdminPasscode() {
  return (process.env.ADMIN_PASSCODE || "").trim();
}
function isSafeString(val, maxLen) {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
}
function isValidImagePath(val) {
  if (val === void 0 || val === null || val === "") return "";
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  if (trimmed === "") return "";
  if (SAFE_ASSET_FILE_RE.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/uploads/")) {
    const base = trimmed.slice("/uploads/".length);
    if (SAFE_UPLOAD_FILE_RE.test(base)) return `/uploads/${base}`;
  }
  return null;
}
function detectImageExtension(buffer) {
  if (buffer.length >= 3 && buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255) {
    return { ext: "jpg", mime: "image/jpeg" };
  }
  if (buffer.length >= 8 && buffer[0] === 137 && buffer[1] === 80 && buffer[2] === 78 && buffer[3] === 71) {
    return { ext: "png", mime: "image/png" };
  }
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP") {
    return { ext: "webp", mime: "image/webp" };
  }
  return null;
}
function maskStudentCode(code) {
  if (code.length <= 4) return code;
  return `${code.slice(0, 4)}\u2022\u2022\u2022${code.slice(-2)}`;
}
function buildReporterMap(students) {
  const map = /* @__PURE__ */ new Map();
  for (const s of students) {
    map.set(s.id, {
      id: s.id,
      fullName: s.fullName,
      department: s.department || "General Studies",
      studentCode: maskStudentCode(s.studentId)
    });
  }
  map.set("admin_system", {
    id: "admin_system",
    fullName: "CampusFind Office",
    department: "Campus Administration",
    studentCode: "ADMIN"
  });
  return map;
}
function toItemDTO(item, reporterMap, matchMap) {
  const reporter = reporterMap.get(item.reporterId) ?? {
    id: item.reporterId,
    fullName: "Campus Student",
    department: "Student Body",
    studentCode: "STU"
  };
  const possibleMatchCount = item.status === "Returned" ? 0 : matchMap.get(item.id)?.length ?? 0;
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
    updatedAt: item.updatedAt
  };
}
async function createSession(userId, role) {
  const now = Date.now();
  const token = crypto2.randomBytes(32).toString("hex");
  await store.insertSession({
    token,
    userId,
    role,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SESSION_TTL_MS).toISOString()
  });
  return token;
}
async function resolveAuth(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  if (!token || token.length < 20) return null;
  const session = await store.findSession(token);
  if (!session) return null;
  if (new Date(session.expiresAt).getTime() <= Date.now()) {
    await store.deleteSession(token);
    return null;
  }
  if (session.role === "admin" && session.userId === "admin_system") {
    const admin = await store.getAdminConfig();
    return {
      token,
      auth: {
        userId: "admin_system",
        role: "admin",
        fullName: admin.fullName || "CampusFind Administrator",
        email: admin.email || "admin@campus.edu",
        studentId: "ADMIN",
        department: "Campus Administration"
      }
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
      department: student.department
    }
  };
}
function requireAuth(req, res, next) {
  resolveAuth(req).then((resolved) => {
    if (!resolved) {
      res.status(401).json({ error: "Please sign in to continue." });
      return;
    }
    req.auth = resolved.auth;
    req.sessionToken = resolved.token;
    next();
  }).catch((err) => {
    console.error("Auth error:", err instanceof Error ? err.message : "Unknown error");
    res.status(503).json({ error: "Authentication service temporarily unavailable." });
  });
}
function requireAdmin(req, res, next) {
  resolveAuth(req).then((resolved) => {
    if (!resolved) {
      res.status(401).json({ error: "Administrator sign-in required." });
      return;
    }
    if (resolved.auth.role !== "admin") {
      res.status(403).json({ error: "Administrator access required for this action." });
      return;
    }
    req.auth = resolved.auth;
    req.sessionToken = resolved.token;
    next();
  }).catch((err) => {
    console.error("Admin auth error:", err instanceof Error ? err.message : "Unknown error");
    res.status(503).json({ error: "Authentication service temporarily unavailable." });
  });
}
function timingSafeStringMatch(input, expected) {
  const a = Buffer.from(input, "utf-8");
  const b = Buffer.from(expected, "utf-8");
  if (a.length !== b.length) return false;
  return crypto2.timingSafeEqual(a, b);
}
function createApiApp() {
  if (!isMongoConfigured()) {
    try {
      ensureDirectories();
    } catch {
    }
  }
  const app2 = express();
  app2.set("trust proxy", 1);
  app2.use(express.json({ limit: "6mb" }));
  app2.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    next();
  });
  app2.get("/favicon.ico", (_req, res) => {
    res.setHeader("Content-Type", "image/svg+xml");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.status(200).send(
      '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" fill="none"><rect width="32" height="32" rx="8" fill="#142B4A"/><path d="M16 6.5C11.86 6.5 8.5 9.86 8.5 14C8.5 19.35 16 25.5 16 25.5C16 25.5 23.5 19.35 23.5 14C23.5 9.86 20.14 6.5 16 6.5Z" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="14" r="2.75" fill="#60A5FA"/></svg>'
    );
  });
  app2.get(
    "/uploads/:filename",
    asyncHandler(async (req, res) => {
      const safeName = path3.basename(req.params.filename || "");
      if (!SAFE_UPLOAD_FILE_RE.test(safeName)) {
        res.status(400).json({ error: "Invalid file name." });
        return;
      }
      const file = await store.getUpload(safeName);
      if (!file) {
        res.status(404).json({ error: "Image not found." });
        return;
      }
      res.setHeader("Content-Type", file.mime);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, max-age=3600");
      res.send(file.buffer);
    })
  );
  app2.get(
    "/api/health",
    asyncHandler(async (_req, res) => {
      try {
        const database = await pingDatabase();
        res.json({ status: "ok", database });
      } catch {
        const issue = getLastMongoIssue();
        res.status(503).json({
          status: "degraded",
          database: "unreachable",
          reason: issue || "connection_failed",
          hint: getMongoIssueHint(issue)
        });
      }
    })
  );
  app2.get(
    "/api/admin/status",
    asyncHandler(async (_req, res) => {
      const admin = await store.getAdminConfig();
      const envPasscode = getEnvAdminPasscode();
      res.json({
        passcodeConfigured: envPasscode.length > 0,
        adminClaimed: admin.claimed,
        setupRequired: envPasscode.length === 0 && !admin.claimed
      });
    })
  );
  app2.post(
    "/api/admin/claim",
    asyncHandler(async (req, res) => {
      const envPasscode = getEnvAdminPasscode();
      if (envPasscode.length > 0) {
        res.status(409).json({ error: "Admin access is already configured via server environment." });
        return;
      }
      const currentAdmin = await store.getAdminConfig();
      if (currentAdmin.claimed) {
        res.status(409).json({ error: "Admin password has already been set up." });
        return;
      }
      const fullName = isSafeString(req.body?.fullName, 80) || "CampusFind Administrator";
      const email = isSafeString(req.body?.email, 120).toLowerCase() || "admin@campus.edu";
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      const confirmPassword = typeof req.body?.confirmPassword === "string" ? req.body.confirmPassword : "";
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: "Admin password must be at least 8 characters long." });
        return;
      }
      if (password !== confirmPassword) {
        res.status(400).json({ error: "Passwords do not match." });
        return;
      }
      const nextAdmin = {
        claimed: true,
        passwordHash: hashPassword(password),
        fullName,
        email,
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      await store.saveAdminConfig(nextAdmin);
      const token = await createSession("admin_system", "admin");
      res.status(201).json({
        token,
        user: {
          userId: "admin_system",
          role: "admin",
          fullName: nextAdmin.fullName,
          email: nextAdmin.email,
          studentId: "ADMIN",
          department: "Campus Administration"
        }
      });
    })
  );
  app2.post(
    "/api/auth/admin-login",
    asyncHandler(async (req, res) => {
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      if (!password) {
        res.status(400).json({ error: "Please enter the administrator password." });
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
          error: "Admin access has not been claimed yet. Use the first-run setup form below.",
          setupRequired: true
        });
        return;
      }
      if (!authorized) {
        res.status(401).json({ error: "Invalid administrator password." });
        return;
      }
      const token = await createSession("admin_system", "admin");
      res.json({
        token,
        user: {
          userId: "admin_system",
          role: "admin",
          fullName: admin.fullName || "CampusFind Administrator",
          email: admin.email || "admin@campus.edu",
          studentId: "ADMIN",
          department: "Campus Administration"
        }
      });
    })
  );
  app2.post(
    "/api/auth/register",
    asyncHandler(async (req, res) => {
      const fullName = isSafeString(req.body?.fullName, 100);
      const studentId = isSafeString(req.body?.studentId, 32).toUpperCase();
      const email = isSafeString(req.body?.email, 120).toLowerCase();
      const department = isSafeString(req.body?.department, 80) || "General Studies";
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      const confirmPassword = typeof req.body?.confirmPassword === "string" ? req.body.confirmPassword : "";
      if (fullName.length < 2) {
        res.status(400).json({ error: "Please enter your full name." });
        return;
      }
      if (!/^[A-Z0-9-]{4,24}$/.test(studentId)) {
        res.status(400).json({ error: "Student ID must be 4\u201324 letters, numbers, or hyphens." });
        return;
      }
      if (!EMAIL_RE.test(email)) {
        res.status(400).json({ error: "Please enter a valid college email address." });
        return;
      }
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: "Password must be between 8 and 128 characters." });
        return;
      }
      if (password !== confirmPassword) {
        res.status(400).json({ error: "Password and confirm password do not match." });
        return;
      }
      const [existingEmail, existingStudentId] = await Promise.all([
        store.findStudentByEmail(email),
        store.findStudentByStudentId(studentId)
      ]);
      if (existingEmail) {
        res.status(409).json({ error: "An account with this college email already exists." });
        return;
      }
      if (existingStudentId) {
        res.status(409).json({ error: "An account with this Student ID is already registered." });
        return;
      }
      const record = {
        id: generateId("stu"),
        studentId,
        fullName,
        email,
        department,
        passwordHash: hashPassword(password),
        role: "student",
        active: true,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      await store.insertStudent(record);
      res.status(201).json({
        ok: true,
        message: "Account created successfully! Please sign in with your college email or Student ID.",
        user: {
          userId: record.id,
          role: record.role,
          fullName: record.fullName,
          email: record.email,
          studentId: record.studentId,
          department: record.department
        }
      });
    })
  );
  app2.post(
    "/api/auth/login",
    asyncHandler(async (req, res) => {
      const identifier = isSafeString(req.body?.identifier, 120);
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      if (!identifier || !password) {
        res.status(400).json({ error: "Please enter your student email or ID and password." });
        return;
      }
      const student = await store.findStudentByIdentifier(identifier);
      if (!student || student.isDemo || !verifyPassword(password, student.passwordHash)) {
        res.status(401).json({ error: "Invalid credentials. Check your email/ID and password or create an account." });
        return;
      }
      if (!student.active) {
        res.status(403).json({ error: "This student account has been deactivated by an administrator." });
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
          department: student.department
        }
      });
    })
  );
  app2.post("/api/auth/forgot-password", (req, res) => {
    const email = isSafeString(req.body?.email, 120);
    if (!EMAIL_RE.test(email)) {
      res.status(400).json({ error: "Please enter a valid college email address." });
      return;
    }
    res.json({
      message: "If an account matches that email, please contact the CampusFind Student Affairs Desk with your college ID to verify and reset your password."
    });
  });
  app2.post(
    "/api/auth/logout",
    asyncHandler(async (req, res) => {
      const resolved = await resolveAuth(req);
      if (resolved) {
        await store.deleteSession(resolved.token);
      }
      res.json({ ok: true });
    })
  );
  app2.get("/api/auth/me", requireAuth, (req, res) => {
    res.json({ user: req.auth });
  });
  app2.post(
    "/api/uploads",
    requireAuth,
    asyncHandler(async (req, res) => {
      const dataUrl = typeof req.body?.dataUrl === "string" ? req.body.dataUrl : "";
      const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!match) {
        res.status(400).json({ error: "Please upload a valid JPEG, PNG, or WebP image." });
        return;
      }
      const buffer = Buffer.from(match[2], "base64");
      if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
        res.status(400).json({ error: "Image must be smaller than 4 MB." });
        return;
      }
      const detected = detectImageExtension(buffer);
      if (!detected) {
        res.status(400).json({ error: "Uploaded file does not appear to be a valid JPEG, PNG, or WebP image." });
        return;
      }
      const filename = `cf_${crypto2.randomBytes(12).toString("hex")}.${detected.ext}`;
      await store.saveUpload(filename, detected.mime, buffer);
      res.status(201).json({ path: `/uploads/${filename}`, size: buffer.length });
    })
  );
  app2.get(
    "/api/dashboard",
    requireAuth,
    asyncHandler(async (req, res) => {
      await store.syncMatchStatuses();
      const db = await readSnapshot();
      const reporterMap = buildReporterMap(db.students);
      const matchMap = computeAllMatches(db.items);
      const itemDTOs = db.items.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((item) => toItemDTO(item, reporterMap, matchMap));
      const itemDtoMap = new Map(itemDTOs.map((d) => [d.id, d]));
      const stats = {
        totalLost: db.items.filter((i) => i.type === "lost" && i.status !== "Returned").length,
        totalFound: db.items.filter((i) => i.type === "found" && i.status !== "Returned").length,
        possibleMatches: db.items.filter((i) => i.status === "Possible Match").length,
        returnedItems: db.items.filter((i) => i.status === "Returned").length,
        myReports: db.items.filter((i) => i.reporterId === req.auth.userId).length,
        unreadMessages: db.messages.filter((m) => m.recipientId === req.auth.userId && !m.read).length
      };
      const userMatches = [];
      for (const dto of itemDTOs) {
        if (dto.reporterId === req.auth.userId && dto.status === "Possible Match") {
          const candidates = buildMatchCandidates(dto.id, matchMap, itemDtoMap);
          if (candidates.length > 0) {
            userMatches.push({ sourceItem: dto, candidates });
          }
        }
      }
      const highlightedMatches = [];
      const seenPairs = /* @__PURE__ */ new Set();
      for (const item of db.items) {
        if (item.type !== "lost" || item.status === "Returned") continue;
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
            reasons: top.reasons
          });
        }
      }
      highlightedMatches.sort((a, b) => b.score - a.score);
      res.json({
        stats,
        recentItems: itemDTOs.slice(0, 6),
        userMatches,
        highlightedMatches: highlightedMatches.slice(0, 4)
      });
    })
  );
  app2.get(
    "/api/items",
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
      const mine = req.query.mine === "true";
      let items = db.items.map((item) => toItemDTO(item, reporterMap, matchMap));
      if (mine) items = items.filter((i) => i.reporterId === req.auth.userId);
      if (type === "lost" || type === "found") items = items.filter((i) => i.type === type);
      if (category && category !== "All") items = items.filter((i) => i.category === category);
      if (location && location !== "all") items = items.filter((i) => i.location.toLowerCase().includes(location));
      if (status && status !== "All") items = items.filter((i) => i.status === status);
      if (dateFrom) items = items.filter((i) => i.eventDate >= dateFrom);
      if (dateTo) items = items.filter((i) => i.eventDate <= dateTo);
      if (q) {
        items = items.filter(
          (i) => i.title.toLowerCase().includes(q) || i.description.toLowerCase().includes(q) || i.category.toLowerCase().includes(q) || i.location.toLowerCase().includes(q) || i.reporter.fullName.toLowerCase().includes(q)
        );
      }
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      res.json({ items });
    })
  );
  app2.get(
    "/api/items/:id",
    requireAuth,
    asyncHandler(async (req, res) => {
      await store.syncMatchStatuses();
      const db = await readSnapshot();
      const item = db.items.find((i) => i.id === req.params.id);
      if (!item) {
        res.status(404).json({ error: "Item report not found." });
        return;
      }
      const reporterMap = buildReporterMap(db.students);
      const matchMap = computeAllMatches(db.items);
      const itemDTOs = db.items.map((i) => toItemDTO(i, reporterMap, matchMap));
      const dtoMap = new Map(itemDTOs.map((d) => [d.id, d]));
      const dto = dtoMap.get(item.id);
      const possibleMatches = buildMatchCandidates(item.id, matchMap, dtoMap);
      const isOwnerOrAdmin = req.auth.role === "admin" || req.auth.userId === item.reporterId;
      const relatedClaims = db.claims.filter((c) => c.itemId === item.id).filter((c) => isOwnerOrAdmin || c.claimantId === req.auth.userId).map((c) => {
        const claimant = reporterMap.get(c.claimantId);
        return {
          ...c,
          claimantName: claimant?.fullName ?? "Campus Student",
          claimantDepartment: claimant?.department ?? ""
        };
      });
      res.json({
        item: dto,
        possibleMatches,
        claims: relatedClaims,
        claimCount: db.claims.filter((c) => c.itemId === item.id).length,
        canManage: isOwnerOrAdmin
      });
    })
  );
  app2.post(
    "/api/items",
    requireAuth,
    asyncHandler(async (req, res) => {
      const type = req.body?.type === "found" ? "found" : "lost";
      const title = isSafeString(req.body?.title, 120);
      const category = isSafeString(req.body?.category, 40);
      const description = isSafeString(req.body?.description, 1e3);
      const location = isSafeString(req.body?.location, 100);
      const eventDate = isSafeString(req.body?.eventDate, 20);
      const imagePath = isValidImagePath(req.body?.imagePath);
      if (title.length < 3) {
        res.status(400).json({ error: "Please enter a descriptive item name (at least 3 characters)." });
        return;
      }
      if (!ITEM_CATEGORIES.includes(category)) {
        res.status(400).json({ error: "Please choose a valid category." });
        return;
      }
      if (description.length < 8) {
        res.status(400).json({ error: "Please include a short description (at least 8 characters)." });
        return;
      }
      if (location.length < 2) {
        res.status(400).json({ error: "Please specify the campus location." });
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
        res.status(400).json({ error: "Please select a valid date." });
        return;
      }
      if (imagePath === null) {
        res.status(400).json({ error: "Invalid image path supplied." });
        return;
      }
      const now = (/* @__PURE__ */ new Date()).toISOString();
      const item = {
        id: generateId("itm"),
        reporterId: req.auth.userId,
        type,
        title,
        category,
        description,
        location,
        eventDate,
        imagePath,
        status: type === "lost" ? "Lost" : "Found",
        createdAt: now,
        updatedAt: now
      };
      await store.insertItem(item);
      const db = await readSnapshot();
      const reporterMap = buildReporterMap(db.students);
      const matchMap = computeAllMatches(db.items);
      const itemDTOs = db.items.map((i) => toItemDTO(i, reporterMap, matchMap));
      const dtoMap = new Map(itemDTOs.map((d) => [d.id, d]));
      res.status(201).json({
        item: dtoMap.get(item.id),
        possibleMatches: buildMatchCandidates(item.id, matchMap, dtoMap)
      });
    })
  );
  app2.put(
    "/api/items/:id",
    requireAuth,
    asyncHandler(async (req, res) => {
      const items = await store.listItems();
      const item = items.find((i) => i.id === req.params.id);
      if (!item) {
        res.status(404).json({ error: "Item report not found." });
        return;
      }
      if (req.auth.role !== "admin" && item.reporterId !== req.auth.userId) {
        res.status(403).json({ error: "You can only edit your own reports." });
        return;
      }
      if (req.body?.title !== void 0) {
        const title = isSafeString(req.body.title, 120);
        if (title.length < 3) {
          res.status(400).json({ error: "Item name must be at least 3 characters." });
          return;
        }
        item.title = title;
      }
      if (req.body?.category !== void 0) {
        const cat = isSafeString(req.body.category, 40);
        if (!ITEM_CATEGORIES.includes(cat)) {
          res.status(400).json({ error: "Invalid category." });
          return;
        }
        item.category = cat;
      }
      if (req.body?.description !== void 0) {
        const desc = isSafeString(req.body.description, 1e3);
        if (desc.length < 8) {
          res.status(400).json({ error: "Description must be at least 8 characters." });
          return;
        }
        item.description = desc;
      }
      if (req.body?.location !== void 0) {
        const loc = isSafeString(req.body.location, 100);
        if (loc.length < 2) {
          res.status(400).json({ error: "Location is required." });
          return;
        }
        item.location = loc;
      }
      if (req.body?.eventDate !== void 0) {
        const date = isSafeString(req.body.eventDate, 20);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          res.status(400).json({ error: "Valid date required." });
          return;
        }
        item.eventDate = date;
      }
      if (req.body?.imagePath !== void 0) {
        const img = isValidImagePath(req.body.imagePath);
        if (img === null) {
          res.status(400).json({ error: "Invalid image path." });
          return;
        }
        item.imagePath = img;
      }
      if (req.body?.status !== void 0) {
        const st = isSafeString(req.body.status, 30);
        if (!ITEM_STATUSES.includes(st)) {
          res.status(400).json({ error: "Invalid status." });
          return;
        }
        item.status = st;
      }
      item.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
      await store.updateItem(item, true);
      const db = await readSnapshot();
      const updated = db.items.find((i) => i.id === item.id) ?? item;
      const reporterMap = buildReporterMap(db.students);
      const matchMap = computeAllMatches(db.items);
      res.json({ item: toItemDTO(updated, reporterMap, matchMap) });
    })
  );
  app2.delete(
    "/api/items/:id",
    requireAuth,
    asyncHandler(async (req, res) => {
      const items = await store.listItems();
      const item = items.find((i) => i.id === req.params.id);
      if (!item) {
        res.status(404).json({ error: "Item report not found." });
        return;
      }
      if (req.auth.role !== "admin" && item.reporterId !== req.auth.userId) {
        res.status(403).json({ error: "You can only delete your own reports." });
        return;
      }
      await store.deleteItemCascade(item.id);
      res.json({ ok: true });
    })
  );
  app2.post(
    "/api/items/:id/messages",
    requireAuth,
    asyncHandler(async (req, res) => {
      const db = await readSnapshot();
      const item = db.items.find((i) => i.id === req.params.id);
      if (!item) {
        res.status(404).json({ error: "Item report not found." });
        return;
      }
      const requestedRecipient = isSafeString(req.body?.recipientId, 80);
      let recipientId = "";
      if (req.auth.userId === item.reporterId) {
        if (!requestedRecipient || requestedRecipient === req.auth.userId) {
          res.status(400).json({ error: "Please select a valid conversation partner to reply to." });
          return;
        }
        const hasThread = db.messages.some(
          (m) => m.itemId === item.id && (m.senderId === requestedRecipient && m.recipientId === req.auth.userId || m.senderId === req.auth.userId && m.recipientId === requestedRecipient)
        );
        const hasClaim = db.claims.some(
          (c) => c.itemId === item.id && c.claimantId === requestedRecipient
        );
        if (!hasThread && !hasClaim) {
          res.status(403).json({ error: "You can only reply to students who messaged or claimed this report." });
          return;
        }
        recipientId = requestedRecipient;
      } else if (req.auth.role === "admin" && requestedRecipient && requestedRecipient !== req.auth.userId) {
        const existsUser = requestedRecipient === item.reporterId || db.students.some((s) => s.id === requestedRecipient);
        if (!existsUser) {
          res.status(400).json({ error: "Recipient account not found." });
          return;
        }
        recipientId = requestedRecipient;
      } else {
        recipientId = item.reporterId;
        if (recipientId === req.auth.userId) {
          res.status(400).json({ error: "You cannot send a message to yourself." });
          return;
        }
      }
      const subject = isSafeString(req.body?.subject, 120) || `Chat: ${item.title}`;
      const body = isSafeString(req.body?.body, 1500);
      if (body.length < 1) {
        res.status(400).json({ error: "Please type a message before sending." });
        return;
      }
      const msg = {
        id: generateId("msg"),
        itemId: item.id,
        senderId: req.auth.userId,
        recipientId,
        subject,
        body,
        read: false,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      await store.insertMessage(msg);
      const reporterMap = buildReporterMap(db.students);
      res.status(201).json({
        message: {
          ...msg,
          itemTitle: item.title,
          senderName: reporterMap.get(msg.senderId)?.fullName ?? "Campus Student",
          recipientName: reporterMap.get(msg.recipientId)?.fullName ?? "Campus Student"
        }
      });
    })
  );
  app2.get(
    "/api/chats/threads",
    requireAuth,
    asyncHandler(async (req, res) => {
      const db = await readSnapshot();
      const reporterMap = buildReporterMap(db.students);
      const itemMap = new Map(db.items.map((i) => [i.id, i]));
      const me = req.auth.userId;
      const isAdmin = req.auth.role === "admin";
      const threadMap = /* @__PURE__ */ new Map();
      for (const m of db.messages) {
        if (!isAdmin && m.senderId !== me && m.recipientId !== me) continue;
        const item = itemMap.get(m.itemId);
        if (!item) continue;
        let partnerId = "";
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
            partnerName: partner?.fullName ?? "Campus Student",
            partnerDepartment: partner?.department ?? "Student Body",
            lastMessage: m.body,
            lastSenderId: m.senderId,
            lastTimestamp: m.createdAt,
            unreadCount: isUnreadForMe ? 1 : 0,
            messageCount: 1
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
      const threads = [...threadMap.values()].sort(
        (a, b) => b.lastTimestamp.localeCompare(a.lastTimestamp)
      );
      res.json({ threads });
    })
  );
  app2.get(
    "/api/items/:id/chat",
    requireAuth,
    asyncHandler(async (req, res) => {
      const db = await readSnapshot();
      const item = db.items.find((i) => i.id === req.params.id);
      if (!item) {
        res.status(404).json({ error: "Item report not found." });
        return;
      }
      const me = req.auth.userId;
      const isAdmin = req.auth.role === "admin";
      const rawPartner = isSafeString(req.query.partnerId, 80);
      const partnerId = rawPartner || (me !== item.reporterId ? item.reporterId : "");
      if (!partnerId) {
        res.json({ messages: [], partner: null, unreadTotal: 0 });
        return;
      }
      const reporterMap = buildReporterMap(db.students);
      const toMarkRead = [];
      const threadMessages = db.messages.filter((m) => {
        if (m.itemId !== item.id) return false;
        if (isAdmin && me !== item.reporterId && me !== partnerId) {
          return m.senderId === partnerId || m.recipientId === partnerId;
        }
        return m.senderId === me && m.recipientId === partnerId || m.senderId === partnerId && m.recipientId === me;
      }).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((m) => {
        if (m.recipientId === me && !m.read) {
          toMarkRead.push(m.id);
        }
        return {
          ...m,
          itemTitle: item.title,
          senderName: reporterMap.get(m.senderId)?.fullName ?? "Campus Student",
          recipientName: reporterMap.get(m.recipientId)?.fullName ?? "Campus Student"
        };
      });
      if (toMarkRead.length > 0) {
        await store.markMessagesRead(toMarkRead);
      }
      const partner = reporterMap.get(partnerId) ?? {
        id: partnerId,
        fullName: "Campus Student",
        department: "Student Body",
        studentCode: "STU"
      };
      const remainingUnread = db.messages.filter(
        (m) => m.recipientId === me && !m.read && !toMarkRead.includes(m.id)
      ).length;
      res.json({
        messages: threadMessages,
        partner,
        unreadTotal: remainingUnread
      });
    })
  );
  app2.get(
    "/api/messages",
    requireAuth,
    asyncHandler(async (req, res) => {
      const db = await readSnapshot();
      const reporterMap = buildReporterMap(db.students);
      const itemTitleMap = new Map(db.items.map((i) => [i.id, i.title]));
      const isAdmin = req.auth.role === "admin";
      const messages = db.messages.filter((m) => isAdmin || m.senderId === req.auth.userId || m.recipientId === req.auth.userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((m) => ({
        ...m,
        itemTitle: itemTitleMap.get(m.itemId) ?? "Campus Report",
        senderName: reporterMap.get(m.senderId)?.fullName ?? "Campus Student",
        recipientName: reporterMap.get(m.recipientId)?.fullName ?? "Campus Student"
      }));
      res.json({ messages });
    })
  );
  app2.patch(
    "/api/messages/:id/read",
    requireAuth,
    asyncHandler(async (req, res) => {
      const messages = await store.listMessages();
      const msg = messages.find((m) => m.id === req.params.id);
      if (!msg) {
        res.status(404).json({ error: "Message not found." });
        return;
      }
      if (req.auth.role !== "admin" && msg.recipientId !== req.auth.userId) {
        res.status(403).json({ error: "Not allowed to update this message." });
        return;
      }
      await store.markMessagesRead([msg.id]);
      res.json({ ok: true });
    })
  );
  app2.post(
    "/api/items/:id/claims",
    requireAuth,
    asyncHandler(async (req, res) => {
      const items = await store.listItems();
      const item = items.find((i) => i.id === req.params.id);
      if (!item) {
        res.status(404).json({ error: "Item report not found." });
        return;
      }
      if (item.status === "Returned") {
        res.status(400).json({ error: "This item has already been marked as returned." });
        return;
      }
      if (item.reporterId === req.auth.userId) {
        res.status(400).json({ error: "You cannot submit a verification claim on your own report." });
        return;
      }
      const verificationDetails = isSafeString(req.body?.verificationDetails, 1200);
      if (verificationDetails.length < 15) {
        res.status(400).json({
          error: "Please share specific identifying details (at least 15 characters) so ownership can be verified."
        });
        return;
      }
      const now = (/* @__PURE__ */ new Date()).toISOString();
      const claim = {
        id: generateId("clm"),
        itemId: item.id,
        claimantId: req.auth.userId,
        verificationDetails,
        status: "pending",
        adminNote: "",
        createdAt: now,
        updatedAt: now
      };
      await store.insertClaim(claim);
      res.status(201).json({ claim });
    })
  );
  app2.get(
    "/api/admin/overview",
    requireAdmin,
    asyncHandler(async (_req, res) => {
      await store.syncMatchStatuses();
      const db = await readSnapshot();
      const reporterMap = buildReporterMap(db.students);
      const matchMap = computeAllMatches(db.items);
      const items = db.items.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((i) => toItemDTO(i, reporterMap, matchMap));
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
        createdAt: s.createdAt
      }));
      const itemMap = new Map(db.items.map((i) => [i.id, i]));
      const claims = db.claims.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((c) => {
        const itm = itemMap.get(c.itemId);
        const claimant = reporterMap.get(c.claimantId);
        return {
          ...c,
          itemTitle: itm?.title ?? "Removed Item",
          itemType: itm?.type ?? "found",
          itemStatus: itm?.status ?? "Found",
          claimantName: claimant?.fullName ?? "Campus Student",
          claimantCode: claimant?.studentCode ?? ""
        };
      });
      res.json({
        stats: {
          totalReports: db.items.length,
          totalStudents: db.students.length,
          pendingClaims: db.claims.filter((c) => c.status === "pending").length,
          possibleMatches: db.items.filter((i) => i.status === "Possible Match").length,
          returnedItems: db.items.filter((i) => i.status === "Returned").length
        },
        items,
        students,
        claims
      });
    })
  );
  app2.patch(
    "/api/admin/items/:id/status",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const status = isSafeString(req.body?.status, 30);
      if (!ITEM_STATUSES.includes(status)) {
        res.status(400).json({ error: "Invalid status value." });
        return;
      }
      const items = await store.listItems();
      const item = items.find((i) => i.id === req.params.id);
      if (!item) {
        res.status(404).json({ error: "Item report not found." });
        return;
      }
      item.status = status;
      item.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
      await store.updateItem(item, status !== "Returned");
      const db = await readSnapshot();
      const updated = db.items.find((i) => i.id === item.id) ?? item;
      const reporterMap = buildReporterMap(db.students);
      const matchMap = computeAllMatches(db.items);
      res.json({ item: toItemDTO(updated, reporterMap, matchMap) });
    })
  );
  app2.patch(
    "/api/admin/claims/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const status = isSafeString(req.body?.status, 20);
      const adminNote = isSafeString(req.body?.adminNote, 400);
      if (status !== "approved" && status !== "rejected" && status !== "pending") {
        res.status(400).json({ error: "Claim status must be pending, approved, or rejected." });
        return;
      }
      const claims = await store.listClaims();
      const claim = claims.find((c) => c.id === req.params.id);
      if (!claim) {
        res.status(404).json({ error: "Claim not found." });
        return;
      }
      claim.status = status;
      claim.adminNote = adminNote;
      claim.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
      await store.updateClaim(claim);
      if (status === "approved") {
        const items = await store.listItems();
        const item = items.find((i) => i.id === claim.itemId);
        if (item) {
          item.status = "Returned";
          item.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
          await store.updateItem(item, false);
        }
        await store.rejectOtherPendingClaims(
          claim.itemId,
          claim.id,
          "Another ownership claim was verified and approved."
        );
      }
      await store.syncMatchStatuses();
      res.json({ claim });
    })
  );
  app2.patch(
    "/api/admin/students/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      if (typeof req.body?.active !== "boolean") {
        res.status(400).json({ error: "Active flag must be a boolean." });
        return;
      }
      const updated = await store.setStudentActive(req.params.id, req.body.active);
      if (!updated) {
        res.status(404).json({ error: "Student account not found." });
        return;
      }
      res.json({ student: { id: updated.id, active: updated.active } });
    })
  );
  app2.delete(
    "/api/admin/items/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const deleted = await store.deleteItemCascade(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: "Item report not found." });
        return;
      }
      res.json({ ok: true });
    })
  );
  app2.all("/api/*", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });
  app2.use(
    (err, _req, res, next) => {
      if (res.headersSent) {
        next(err);
        return;
      }
      if (err?.type === "entity.too.large" || err?.status === 413) {
        res.status(413).json({ error: "Image is too large. Please upload a JPEG, PNG, or WebP under 4 MB." });
        return;
      }
      if (err?.type === "entity.parse.failed" || err instanceof SyntaxError) {
        res.status(400).json({ error: "Invalid JSON request payload." });
        return;
      }
      console.error("Unhandled middleware error:", err?.message || "Unknown error");
      res.status(500).json({ error: "An unexpected server error occurred." });
    }
  );
  return app2;
}

// server/vercel-entry.ts
var app = createApiApp();
function restoreOriginalUrl(rawUrl) {
  const parsed = new URL(rawUrl, "http://localhost");
  const forwardedPath = parsed.searchParams.get("__cf_path");
  if (!forwardedPath) {
    return rawUrl;
  }
  parsed.searchParams.delete("__cf_path");
  const qs = parsed.searchParams.toString();
  if ((forwardedPath.startsWith("/api/") || forwardedPath.startsWith("/uploads/")) && !forwardedPath.includes("..") && !forwardedPath.includes("\\")) {
    return qs ? `${forwardedPath}?${qs}` : forwardedPath;
  }
  return qs ? `${parsed.pathname}?${qs}` : parsed.pathname;
}
function handler(req, res) {
  if (req.url) {
    req.url = restoreOriginalUrl(req.url);
  }
  const maybePreparsed = req;
  if (maybePreparsed.body !== void 0 && maybePreparsed.readableEnded && !maybePreparsed._body) {
    maybePreparsed._body = true;
  }
  app(req, res);
}
export {
  handler as default
};
