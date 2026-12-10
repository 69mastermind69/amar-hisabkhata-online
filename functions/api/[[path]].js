
"use strict";

/* ==========================================
   AMAR HISABKHATA
   Cloudflare Pages Functions API
   Database: Cloudflare D1
========================================== */

const COOKIE_NAME = "__Host-ahk_admin";
const SESSION_DURATION = 30 * 60;
const MAX_NAME_LENGTH = 80;
const MAX_NOTE_LENGTH = 200;
const MAX_AMOUNT = 1000000000000;

/* ==========================================
   RESPONSE HELPERS
========================================== */

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders
    }
  });
}

function error(message, status = 400) {
  return json({ error: message }, status);
}

async function readJSON(request) {
  try {
    return await request.json();
  } catch {
    throw new Error("সঠিক JSON তথ্য পাঠানো হয়নি।");
  }
}

/* ==========================================
   VALIDATION HELPERS
========================================== */

function validName(value) {
  return typeof value === "string" &&
    value.trim().length > 0 &&
    value.trim().length <= MAX_NAME_LENGTH;
}

function validAmount(value) {
  const amount = Number(value);

  return Number.isFinite(amount) &&
    amount > 0 &&
    amount <= MAX_AMOUNT;
}

function validDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);

  return date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day;
}

function validId(value) {
  const id = Number(value);

  return Number.isSafeInteger(id) && id > 0;
}

function validTransaction(data, personIds = null) {
  if (!data || typeof data !== "object") return false;

  if (
    !validId(data.personId) ||
    !["deposit", "withdraw"].includes(data.type) ||
    !validAmount(data.amount) ||
    !validDate(data.date) ||
    String(data.note || "").length > MAX_NOTE_LENGTH
  ) {
    return false;
  }

  if (
    personIds &&
    !personIds.has(Number(data.personId))
  ) {
    return false;
  }

  return true;
}

/* ==========================================
   REQUEST ORIGIN CHECK
========================================== */

function validOrigin(request) {
  const origin = request.headers.get("Origin");

  // Browsers normally send Origin for these requests.
  if (!origin) return true;

  try {
    return new URL(origin).origin ===
      new URL(request.url).origin;
  } catch {
    return false;
  }
}

/* ==========================================
   COOKIE HELPERS
========================================== */

function getCookie(request, name) {
  const cookieHeader = request.headers.get("Cookie") || "";

  const cookies = cookieHeader.split(";");

  for (const cookie of cookies) {
    const separator = cookie.indexOf("=");

    if (separator < 0) continue;

    const key = cookie.slice(0, separator).trim();
    const value = cookie.slice(separator + 1).trim();

    if (key === name) return value;
  }

  return null;
}

function base64urlEncode(value) {
  const bytes = new TextEncoder().encode(value);

  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64urlDecode(value) {
  const normalized = value
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const padded = normalized.padEnd(
    Math.ceil(normalized.length / 4) * 4,
    "="
  );

  const binary = atob(padded);
  const bytes = Uint8Array.from(
    binary,
    character => character.charCodeAt(0)
  );

  return new TextDecoder().decode(bytes);
}

/* ==========================================
   HMAC SESSION SIGNING
========================================== */

async function getSigningKey(secret) {
  if (
    typeof secret !== "string" ||
    secret.length < 32
  ) {
    throw new Error(
      "SESSION_SECRET সেট করা নেই অথবা যথেষ্ট দীর্ঘ নয়।"
    );
  }

  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    {
      name: "HMAC",
      hash: "SHA-256"
    },
    false,
    ["sign", "verify"]
  );
}

async function createSessionToken(secret) {
  const payload = JSON.stringify({
    exp: Math.floor(Date.now() / 1000) + SESSION_DURATION
  });

  const encodedPayload = base64urlEncode(payload);
  const key = await getSigningKey(secret);

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(encodedPayload)
  );

  const signatureBytes = new Uint8Array(signature);

  let binary = "";

  for (const byte of signatureBytes) {
    binary += String.fromCharCode(byte);
  }

  const encodedSignature = btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");

  return `${encodedPayload}.${encodedSignature}`;
}

async function verifySessionToken(token, secret) {
  if (!token || typeof token !== "string") return false;

  const parts = token.split(".");

  if (parts.length !== 2) return false;

  try {
    const [payloadPart, signaturePart] = parts;

    const key = await getSigningKey(secret);

    const normalizedSignature = signaturePart
      .replace(/-/g, "+")
      .replace(/_/g, "/");

    const paddedSignature = normalizedSignature.padEnd(
      Math.ceil(normalizedSignature.length / 4) * 4,
      "="
    );

    const signatureBinary = atob(paddedSignature);

    const signatureBytes = Uint8Array.from(
      signatureBinary,
      character => character.charCodeAt(0)
    );

    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      signatureBytes,
      new TextEncoder().encode(payloadPart)
    );

    if (!valid) return false;

    const payload = JSON.parse(
      base64urlDecode(payloadPart)
    );

    return Number.isInteger(payload.exp) &&
      payload.exp > Math.floor(Date.now() / 1000);

  } catch {
    return false;
  }
}

/* ==========================================
   ADMIN AUTHENTICATION
========================================== */

async function isAdmin(request, env) {
  const token = getCookie(request, COOKIE_NAME);

  if (!token || !env.SESSION_SECRET) return false;

  return verifySessionToken(
    token,
    env.SESSION_SECRET
  );
}

function adminCookie(token) {
  return [
    `${COOKIE_NAME}=${token}`,
    "HttpOnly",
    "Secure",
    "SameSite=Strict",
    "Path=/",
    `Max-Age=${SESSION_DURATION}`
  ].join("; ");
}

function clearAdminCookie() {
  return [
    `${COOKIE_NAME}=`,
    "HttpOnly",
    "Secure",
    "SameSite=Strict",
    "Path=/",
    "Max-Age=0"
  ].join("; ");
}

/* ==========================================
   ADMIN CODE COMPARISON
========================================== */

function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") {
    return false;
  }

  const encoder = new TextEncoder();

  const first = encoder.encode(a);
  const second = encoder.encode(b);

  let difference = first.length ^ second.length;

  const length = Math.max(first.length, second.length);

  for (let i = 0; i < length; i++) {
    difference |=
      (first[i] || 0) ^ (second[i] || 0);
  }

  return difference === 0;
}

/* ==========================================
   DATABASE CHECK
========================================== */

function requireDatabase(env) {
  if (!env.DB) {
    throw new Error(
      "D1 database binding পাওয়া যায়নি।"
    );
  }
}

/* ==========================================
   GET ALL DATA
========================================== */

async function getAllData(env) {
  const [peopleResult, transactionResult] =
    await Promise.all([
      env.DB.prepare(`
        SELECT id, name, createdAt, updatedAt
        FROM people
        ORDER BY id DESC
      `).all(),

      env.DB.prepare(`
        SELECT
          id,
          personId,
          type,
          amount,
          date,
          note,
          createdAt
        FROM transactions
        ORDER BY date DESC, id DESC
      `).all()
    ]);

  return {
    people: peopleResult.results || [],
    transactions: transactionResult.results || []
  };
}

/* ==========================================
   GET ADMIN STATUS
========================================== */

async function adminStatus(request, env) {
  const authenticated = await isAdmin(request, env);

  return json({ authenticated });
}

/* ==========================================
   ADMIN LOGIN
========================================== */

async function adminLogin(request, env) {
  if (!env.ADMIN_CODE || !env.SESSION_SECRET) {
    return error(
      "Admin configuration সম্পূর্ণ করা হয়নি।",
      503
    );
  }

  const body = await readJSON(request);

  if (typeof body.code !== "string") {
    return error("Admin Code সঠিক নয়।", 401);
  }

  if (!constantTimeEqual(body.code, env.ADMIN_CODE)) {
    return error("Admin Code সঠিক নয়।", 401);
  }

  const token = await createSessionToken(
    env.SESSION_SECRET
  );

  return json(
    { success: true, authenticated: true },
    200,
    { "Set-Cookie": adminCookie(token) }
  );
}

/* ==========================================
   ADMIN LOGOUT
========================================== */

function adminLogout() {
  return json(
    { success: true },
    200,
    { "Set-Cookie": clearAdminCookie() }
  );
}

/* ==========================================
   ADD PERSON - PUBLIC
========================================== */

async function addPerson(request, env) {
  const body = await readJSON(request);

  if (!validName(body.name)) {
    return error(
      `নাম ১ থেকে ${MAX_NAME_LENGTH} অক্ষরের মধ্যে লিখুন।`
    );
  }

  const name = body.name.trim();

  const duplicate = await env.DB.prepare(`
    SELECT id
    FROM people
    WHERE name = ? COLLATE NOCASE
    LIMIT 1
  `).bind(name).first();

  if (duplicate) {
    return error("এই নামটি আগে থেকেই আছে।", 409);
  }

  const createdAt = new Date().toISOString();

  const result = await env.DB.prepare(`
    INSERT INTO people (name, createdAt)
    VALUES (?, ?)
  `).bind(name, createdAt).run();

  const id = Number(result.meta?.last_row_id);

  return json({
    success: true,
    person: {
      id,
      name,
      createdAt
    }
  }, 201);
}

/* ==========================================
   ADD TRANSACTION - PUBLIC
========================================== */

async function addTransaction(request, env) {
  const body = await readJSON(request);

  if (!validTransaction(body)) {
    return error("লেনদেনের তথ্য সঠিক নয়।");
  }

  const person = await env.DB.prepare(`
    SELECT id
    FROM people
    WHERE id = ?
    LIMIT 1
  `).bind(Number(body.personId)).first();

  if (!person) {
    return error("এই ব্যক্তি ডেটাবেসে পাওয়া যায়নি।", 404);
  }

  const createdAt = new Date().toISOString();

  const result = await env.DB.prepare(`
    INSERT INTO transactions (
      personId,
      type,
      amount,
      date,
      note,
      createdAt
    )
    VALUES (?, ?, ?, ?, ?, ?)
  `).bind(
    Number(body.personId),
    body.type,
    Number(body.amount),
    body.date,
    String(body.note || "").trim(),
    createdAt
  ).run();

  return json({
    success: true,
    transaction: {
      id: Number(result.meta?.last_row_id),
      personId: Number(body.personId),
      type: body.type,
      amount: Number(body.amount),
      date: body.date,
      note: String(body.note || "").trim(),
      createdAt
    }
  }, 201);
}

/* ==========================================
   EDIT PERSON - ADMIN ONLY
========================================== */

async function editPerson(id, request, env) {
  if (!validId(id)) {
    return error("ব্যক্তির ID সঠিক নয়।");
  }

  const body = await readJSON(request);

  if (!validName(body.name)) {
    return error(
      `নাম ১ থেকে ${MAX_NAME_LENGTH} অক্ষরের মধ্যে লিখুন।`
    );
  }

  const name = body.name.trim();

  const duplicate = await env.DB.prepare(`
    SELECT id
    FROM people
    WHERE name = ? COLLATE NOCASE
      AND id != ?
    LIMIT 1
  `).bind(name, Number(id)).first();

  if (duplicate) {
    return error("এই নামটি অন্য একজনের আছে।", 409);
  }

  const result = await env.DB.prepare(`
    UPDATE people
    SET name = ?, updatedAt = ?
    WHERE id = ?
  `).bind(
    name,
    new Date().toISOString(),
    Number(id)
  ).run();

  if (!result.meta?.changes) {
    return error("ব্যক্তিকে পাওয়া যায়নি।", 404);
  }

  return json({ success: true });
}

/* ==========================================
   DELETE PERSON - ADMIN ONLY
========================================== */

async function removePerson(id, env) {
  if (!validId(id)) {
    return error("ব্যক্তির ID সঠিক নয়।");
  }

  const person = await env.DB.prepare(`
    SELECT id
    FROM people
    WHERE id = ?
    LIMIT 1
  `).bind(Number(id)).first();

  if (!person) {
    return error("ব্যক্তিকে পাওয়া যায়নি।", 404);
  }

  // Delete transactions and person in one D1 batch.
  await env.DB.batch([
    env.DB.prepare(`
      DELETE FROM transactions
      WHERE personId = ?
    `).bind(Number(id)),

    env.DB.prepare(`
      DELETE FROM people
      WHERE id = ?
    `).bind(Number(id))
  ]);

  return json({ success: true });
}

/* ==========================================
   EDIT TRANSACTION - ADMIN ONLY
========================================== */

async function editTransaction(id, request, env) {
  if (!validId(id)) {
    return error("লেনদেনের ID সঠিক নয়।");
  }

  const body = await readJSON(request);

  if (
    !validAmount(body.amount) ||
    !validDate(body.date) ||
    String(body.note || "").length > MAX_NOTE_LENGTH
  ) {
    return error("লেনদেনের তথ্য সঠিক নয়।");
  }

  const result = await env.DB.prepare(`
    UPDATE transactions
    SET amount = ?, date = ?, note = ?
    WHERE id = ?
  `).bind(
    Number(body.amount),
    body.date,
    String(body.note || "").trim(),
    Number(id)
  ).run();

  if (!result.meta?.changes) {
    return error("লেনদেন পাওয়া যায়নি।", 404);
  }

  return json({ success: true });
}

/* ==========================================
   DELETE TRANSACTION - ADMIN ONLY
========================================== */

async function removeTransaction(id, env) {
  if (!validId(id)) {
    return error("লেনদেনের ID সঠিক নয়।");
  }

  const result = await env.DB.prepare(`
    DELETE FROM transactions
    WHERE id = ?
  `).bind(Number(id)).run();

  if (!result.meta?.changes) {
    return error("লেনদেন পাওয়া যায়নি।", 404);
  }

  return json({ success: true });
}

/* ==========================================
   CLEAR ALL DATA - ADMIN ONLY
========================================== */

async function clearAllData(env) {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM transactions"),
    env.DB.prepare("DELETE FROM people")
  ]);

  return json({ success: true });
}

/* ==========================================
   BACKUP IMPORT - ADMIN ONLY
========================================== */

async function importBackup(request, env) {
  const backup = await readJSON(request);

  if (
    !backup ||
    !Array.isArray(backup.people) ||
    !Array.isArray(backup.transactions)
  ) {
    return error("ব্যাকআপ ফাইলের গঠন সঠিক নয়।");
  }

  if (
    backup.people.length > 500 ||
    backup.transactions.length > 2000
  ) {
    return error(
      "এই ব্যাকআপে অতিরিক্ত রেকর্ড আছে।"
    );
  }

  const personIds = new Set();
  const names = new Set();

  for (const person of backup.people) {
    if (
      !person ||
      !validId(person.id) ||
      !validName(person.name)
    ) {
      return error("ব্যাকআপে ভুল ব্যক্তি তথ্য আছে।");
    }

    const id = Number(person.id);
    const name = person.name.trim().toLowerCase();

    if (personIds.has(id) || names.has(name)) {
      return error(
        "ব্যাকআপে একই ID অথবা একই নাম একাধিকবার আছে।"
      );
    }

    personIds.add(id);
    names.add(name);
  }

  for (const transaction of backup.transactions) {
    if (
      !transaction ||
      !validId(transaction.id) ||
      !validTransaction(transaction, personIds)
    ) {
      return error("ব্যাকআপে ভুল লেনদেনের তথ্য আছে।");
    }
  }

  const transactionIds = new Set();

  for (const transaction of backup.transactions) {
    const id = Number(transaction.id);

    if (transactionIds.has(id)) {
      return error(
        "ব্যাকআপে একই Transaction ID একাধিকবার আছে।"
      );
    }

    transactionIds.add(id);
  }

  const statements = [
    env.DB.prepare("DELETE FROM transactions"),
    env.DB.prepare("DELETE FROM people")
  ];

  for (const person of backup.people) {
    statements.push(
      env.DB.prepare(`
        INSERT INTO people (
          id,
          name,
          createdAt,
          updatedAt
        )
        VALUES (?, ?, ?, ?)
      `).bind(
        Number(person.id),
        person.name.trim(),
        person.createdAt || new Date().toISOString(),
        person.updatedAt || null
      )
    );
  }

  for (const transaction of backup.transactions) {
    statements.push(
      env.DB.prepare(`
        INSERT INTO transactions (
          id,
          personId,
          type,
          amount,
          date,
          note,
          createdAt
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).bind(
        Number(transaction.id),
        Number(transaction.personId),
        transaction.type,
        Number(transaction.amount),
        transaction.date,
        String(transaction.note || "").trim(),
        transaction.createdAt || new Date().toISOString()
      )
    );
  }

  // D1 batch executes the replacement as a transaction.
  await env.DB.batch(statements);

  return json({
    success: true,
    peopleImported: backup.people.length,
    transactionsImported: backup.transactions.length
  });
}

/* ==========================================
   MAIN ROUTER
========================================== */

export async function onRequest(context) {
  const { request, env } = context;

  try {
    requireDatabase(env);

    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api/, "") || "/";
    const method = request.method.toUpperCase();

    if (method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Allow": "GET, POST, PUT, DELETE, OPTIONS"
        }
      });
    }

    // Check origin for every request that changes data or session.
    if (
      ["POST", "PUT", "PATCH", "DELETE"].includes(method) &&
      !validOrigin(request)
    ) {
      return error("অনুমোদিত নয়।", 403);
    }

    /* ---------- PUBLIC READ ROUTES ---------- */

    if (method === "GET" && path === "/data") {
      return json(await getAllData(env));
    }

    if (
      method === "GET" &&
      path === "/admin/status"
    ) {
      return adminStatus(request, env);
    }

    /* ---------- ADMIN LOGIN / LOGOUT ---------- */

    if (
      method === "POST" &&
      path === "/admin/login"
    ) {
      return adminLogin(request, env);
    }

    if (
      method === "POST" &&
      path === "/admin/logout"
    ) {
      return adminLogout();
    }

    /* ---------- PUBLIC CREATE ROUTES ---------- */

    if (
      method === "POST" &&
      path === "/people"
    ) {
      return addPerson(request, env);
    }

    if (
      method === "POST" &&
      path === "/transactions"
    ) {
      return addTransaction(request, env);
    }

    /* ---------- ADMIN-ONLY ROUTES ---------- */

    const adminRequired =
      path.startsWith("/admin/") ||
      /^\/people\/[^/]+$/.test(path) ||
      /^\/transactions\/[^/]+$/.test(path);

    if (adminRequired) {
      const authenticated = await isAdmin(request, env);

      if (!authenticated) {
        return error(
          "এই কাজের জন্য Admin Login প্রয়োজন।",
          401
        );
      }
    }

    if (
      method === "DELETE" &&
      path === "/admin/data"
    ) {
      return clearAllData(env);
    }

    if (
      method === "POST" &&
      path === "/admin/backup/import"
    ) {
      return importBackup(request, env);
    }

    /* ---------- PERSON ROUTES ---------- */

    const personMatch = path.match(/^\/people\/([^/]+)$/);

    if (personMatch) {
      const id = decodeURIComponent(personMatch[1]);

      if (method === "PUT") {
        return editPerson(id, request, env);
      }

      if (method === "DELETE") {
        return removePerson(id, env);
      }
    }

    /* ---------- TRANSACTION ROUTES ---------- */

    const transactionMatch = path.match(
      /^\/transactions\/([^/]+)$/
    );

    if (transactionMatch) {
      const id = decodeURIComponent(transactionMatch[1]);

      if (method === "PUT") {
        return editTransaction(id, request, env);
      }

      if (method === "DELETE") {
        return removeTransaction(id, env);
      }
    }

    return error("API route পাওয়া যায়নি।", 404);

  } catch (err) {
    console.error("API error:", err);

    return error(
      "সার্ভারে সমস্যা হয়েছে। সেটআপ ও ডেটাবেস পরীক্ষা করুন।",
      500
    );
  }
}
