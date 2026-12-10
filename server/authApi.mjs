import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PIN_STORE_FILE = path.join(__dirname, '.auth-pins.json');
const MAX_BODY_BYTES = 16 * 1024;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 60 * 1000;

function phoneDigits(phone = '') {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function isValidFourDigitPin(pin = '') {
  return /^\d{4}$/.test(String(pin || '').trim());
}

export function hashPinRecord(pin, phone) {
  if (!isValidFourDigitPin(pin)) {
    throw new Error('Security PIN must be exactly 4 digits.');
  }
  const salt = crypto.randomBytes(12).toString('hex');
  const norm = phoneDigits(phone);
  const hash = crypto
    .createHash('sha256')
    .update(`cc_pin_v1:${salt}:${norm}:${pin}`)
    .digest('hex');
  return `v1$${salt}$${hash}`;
}

export function verifyPinRecord(pin, phone, storedHash) {
  if (!isValidFourDigitPin(pin) || !storedHash || typeof storedHash !== 'string') {
    return false;
  }
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;
  const [, salt, expectedHex] = parts;
  const norm = phoneDigits(phone);
  const actualHex = crypto
    .createHash('sha256')
    .update(`cc_pin_v1:${salt}:${norm}:${pin}`)
    .digest('hex');
  const a = Buffer.from(actualHex, 'utf8');
  const b = Buffer.from(expectedHex, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function loadLocalPinMap() {
  try {
    if (fs.existsSync(PIN_STORE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PIN_STORE_FILE, 'utf8'));
      return parsed && typeof parsed === 'object' ? parsed : {};
    }
  } catch {
    // Ignore parse error
  }
  return {};
}

function saveLocalPinMap(map) {
  try {
    fs.writeFileSync(PIN_STORE_FILE, JSON.stringify(map, null, 2), 'utf8');
  } catch {
    // Ignore read-only fs errors
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Request body too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(new Error('Invalid JSON payload.'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function getSupabaseFromConfig(getConfig) {
  const cfg = getConfig ? getConfig() : {};
  const url = (cfg.supabaseUrl || process.env.VITE_SUPABASE_URL || '').trim();
  const key = (cfg.supabaseAnonKey || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export function createAuthMiddleware(getConfig) {
  const pinStore = loadLocalPinMap();
  const attemptTracker = new Map();

  async function lookupStoredHash(digits, supabase) {
    if (supabase) {
      try {
        const { data, error } = await supabase.from('cc_users').select('phone, pin_hash');
        if (!error && Array.isArray(data)) {
          const match = data.find((u) => phoneDigits(u.phone) === digits && u.pin_hash);
          if (match?.pin_hash) {
            pinStore[digits] = match.pin_hash;
            saveLocalPinMap(pinStore);
            return match.pin_hash;
          }
        }
      } catch {
        // Fallback smoothly if pin_hash column does not exist yet
      }
    }
    return pinStore[digits] || '';
  }

  async function persistStoredHash(digits, pinHash, supabase) {
    pinStore[digits] = pinHash;
    saveLocalPinMap(pinStore);
    if (supabase) {
      try {
        const { data } = await supabase.from('cc_users').select('id, phone');
        const match = Array.isArray(data)
          ? data.find((u) => phoneDigits(u.phone) === digits)
          : null;
        if (match?.id) {
          await supabase.from('cc_users').update({ pin_hash: pinHash }).eq('id', match.id);
        }
      } catch {
        // Non-blocking fallback when schema migration not run yet
      }
    }
  }

  return async function authMiddleware(req, res, next) {
    const parsed = new URL(req.url || '/', 'http://localhost');
    if (!parsed.pathname.startsWith('/api/auth/')) {
      return next();
    }

    const supabase = getSupabaseFromConfig(getConfig);

    try {
      if (parsed.pathname === '/api/auth/pin-status' && req.method === 'GET') {
        const phone = parsed.searchParams.get('phone') || '';
        const digits = phoneDigits(phone);
        if (digits.length < 7) {
          return sendJson(res, 400, { error: 'Valid mobile number required.' });
        }
        const stored = await lookupStoredHash(digits, supabase);
        return sendJson(res, 200, { hasPin: Boolean(stored) });
      }

      if (parsed.pathname === '/api/auth/set-pin' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const digits = phoneDigits(body.phone || '');
        const pin = String(body.pin || '').trim();
        const currentPin = String(body.currentPin || '').trim();

        if (digits.length < 7) {
          return sendJson(res, 400, { error: 'Valid mobile number required.' });
        }
        if (!isValidFourDigitPin(pin)) {
          return sendJson(res, 400, { error: 'Security PIN must be exactly 4 digits.' });
        }

        const existingHash = await lookupStoredHash(digits, supabase);
        if (existingHash && currentPin) {
          if (!verifyPinRecord(currentPin, digits, existingHash)) {
            return sendJson(res, 403, { error: 'Current 4-digit PIN is incorrect.' });
          }
        } else if (existingHash && !body.signedInOverride) {
          return sendJson(res, 409, {
            error: 'Account already has a Security PIN. Verify existing PIN first.',
          });
        }

        const newHash = hashPinRecord(pin, digits);
        await persistStoredHash(digits, newHash, supabase);
        attemptTracker.delete(digits);
        return sendJson(res, 200, { ok: true });
      }

      if (parsed.pathname === '/api/auth/verify-pin' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const digits = phoneDigits(body.phone || '');
        const pin = String(body.pin || '').trim();
        if (digits.length < 7 || !isValidFourDigitPin(pin)) {
          return sendJson(res, 400, { error: 'Enter mobile number and 4-digit PIN.' });
        }

        const now = Date.now();
        const tracker = attemptTracker.get(digits) || { failures: 0, lockedUntil: 0 };
        if (tracker.lockedUntil > now) {
          const waitSec = Math.ceil((tracker.lockedUntil - now) / 1000);
          return sendJson(res, 429, {
            error: `Too many wrong attempts. Try again in ${waitSec}s.`,
          });
        }

        const stored = await lookupStoredHash(digits, supabase);
        if (!stored) {
          return sendJson(res, 200, { ok: true, needsPinSetup: true });
        }

        if (!verifyPinRecord(pin, digits, stored)) {
          const failures = tracker.failures + 1;
          attemptTracker.set(digits, {
            failures,
            lockedUntil: failures >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_MS : 0,
          });
          return sendJson(res, 401, {
            error:
              failures >= MAX_FAILED_ATTEMPTS
                ? 'Too many wrong attempts. Account locked for 60 seconds.'
                : `Incorrect 4-digit PIN (${MAX_FAILED_ATTEMPTS - failures} tries left).`,
          });
        }

        attemptTracker.delete(digits);
        return sendJson(res, 200, { ok: true });
      }

      return sendJson(res, 404, { error: 'Unknown auth endpoint.' });
    } catch (err) {
      return sendJson(res, 500, {
        error: err instanceof Error ? err.message : 'Auth service error.',
      });
    }
  };
}
