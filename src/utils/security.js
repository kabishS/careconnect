export function validatePinFormat(pin) {
  return /^\d{4}$/.test(String(pin || '').trim());
}

export function normalizePhoneDigits(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export async function sha256Hex(input) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }
  const encoded = new TextEncoder().encode(input);
  const digest = await subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function createSaltedPinHash(pin, phone) {
  if (!validatePinFormat(pin)) {
    throw new Error('PIN must be exactly 4 digits.');
  }
  const bytes = new Uint8Array(12);
  globalThis.crypto.getRandomValues(bytes);
  const salt = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const normalizedPhone = normalizePhoneDigits(phone);
  const hash = await sha256Hex(`cc_pin_v1:${salt}:${normalizedPhone}:${pin}`);
  return `v1$${salt}$${hash}`;
}

export async function verifySaltedPinHash(pin, phone, storedHash) {
  if (!validatePinFormat(pin) || !storedHash) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;
  const [, salt, expectedHex] = parts;
  const normalizedPhone = normalizePhoneDigits(phone);
  const actualHex = await sha256Hex(`cc_pin_v1:${salt}:${normalizedPhone}:${pin}`);
  if (actualHex.length !== expectedHex.length) return false;
  let diff = 0;
  for (let i = 0; i < actualHex.length; i += 1) {
    diff |= actualHex.charCodeAt(i) ^ expectedHex.charCodeAt(i);
  }
  return diff === 0;
}
