import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {
  createAuthMiddleware,
  hashPinRecord,
  isValidFourDigitPin,
  verifyPinRecord,
} from '../server/authApi.mjs';
import { createGroqMiddleware } from '../server/groqApi.mjs';
import { createPushMiddleware } from '../server/pushService.mjs';

test('PIN format validation accepts only 4 numeric digits', () => {
  assert.equal(isValidFourDigitPin('2468'), true);
  assert.equal(isValidFourDigitPin('0000'), true);
  assert.equal(isValidFourDigitPin('123'), false);
  assert.equal(isValidFourDigitPin('12345'), false);
  assert.equal(isValidFourDigitPin('12ab'), false);
  assert.equal(isValidFourDigitPin(''), false);
});

test('Salted SHA-256 PIN hash verifies matching phone + PIN and rejects wrong phone/PIN', () => {
  const hashA = hashPinRecord('4321', '+91 98401 11223');
  assert.ok(hashA.startsWith('v1$'));
  assert.equal(verifyPinRecord('4321', '9840111223', hashA), true);
  assert.equal(verifyPinRecord('4321', '+919840111223', hashA), true);
  assert.equal(verifyPinRecord('1111', '9840111223', hashA), false);
  assert.equal(verifyPinRecord('4321', '9999988888', hashA), false);
});

test('Auth, Groq status, and Push health HTTP endpoints work end-to-end with PIN lockout protection', async () => {
  const authMiddleware = createAuthMiddleware(() => ({}));
  const groqMiddleware = createGroqMiddleware(() => '');
  const pushMiddleware = createPushMiddleware(() => ({}));

  const server = http.createServer((req, res) => {
    authMiddleware(req, res, () => {
      groqMiddleware(req, res, () => {
        pushMiddleware(req, res, () => {
          res.statusCode = 404;
          res.end('Not found');
        });
      });
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const testPhone = '+91 90000 54321';

  const pinStoreFile = path.resolve(process.cwd(), 'server', '.auth-pins.json');
  const hadFileBefore = fs.existsSync(pinStoreFile);
  const backupBefore = hadFileBefore ? fs.readFileSync(pinStoreFile, 'utf8') : null;

  try {
    // 1. Health & AI status
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);

    const aiStatusRes = await fetch(`${baseUrl}/api/ai/status`);
    assert.equal(aiStatusRes.status, 200);
    const aiStatus = await aiStatusRes.json();
    assert.equal(aiStatus.configured, false);

    // 2. Set PIN & Verify PIN
    const setRes = await fetch(`${baseUrl}/api/auth/set-pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: testPhone, pin: '7890', signedInOverride: true }),
    });
    assert.equal(setRes.status, 200);
    const setJson = await setRes.json();
    assert.equal(setJson.ok, true);

    const statusRes = await fetch(
      `${baseUrl}/api/auth/pin-status?phone=${encodeURIComponent(testPhone)}`,
    );
    const statusJson = await statusRes.json();
    assert.equal(statusJson.hasPin, true);

    const okVerifyRes = await fetch(`${baseUrl}/api/auth/verify-pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: testPhone, pin: '7890' }),
    });
    assert.equal(okVerifyRes.status, 200);

    // 3. Wrong PIN triggers 401 and locks out on 5th failure with 429
    for (let i = 0; i < 4; i += 1) {
      const bad = await fetch(`${baseUrl}/api/auth/verify-pin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: testPhone, pin: '0000' }),
      });
      assert.equal(bad.status, 401);
    }
    const fifthBad = await fetch(`${baseUrl}/api/auth/verify-pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: testPhone, pin: '0000' }),
    });
    assert.equal(fifthBad.status, 401);

    const lockedRes = await fetch(`${baseUrl}/api/auth/verify-pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: testPhone, pin: '7890' }),
    });
    assert.equal(lockedRes.status, 429);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (hadFileBefore && backupBefore !== null) {
      fs.writeFileSync(pinStoreFile, backupBefore, 'utf8');
    } else if (fs.existsSync(pinStoreFile)) {
      fs.unlinkSync(pinStoreFile);
    }
  }
});
