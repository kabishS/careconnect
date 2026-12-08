import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const require = createRequire(import.meta.url);
const webPush = require('web-push');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VAPID_FILE = path.join(__dirname, '.vapid-keys.json');
const STORE_FILE = path.join(__dirname, '.push-store.json');

function phoneDigits(phone = '') {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function readJsonFile(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch {
    // Ignore parse error
  }
  return fallback;
}

function writeJsonFile(filePath, data) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch {
    // Ignore disk write failure on read-only environments
  }
}

function loadStore() {
  const raw = readJsonFile(STORE_FILE, {});
  return {
    subscriptions: Array.isArray(raw.subscriptions) ? raw.subscriptions : [],
    reminders: Array.isArray(raw.reminders) ? raw.reminders : [],
  };
}

let storeCache = loadStore();

function saveStore() {
  writeJsonFile(STORE_FILE, storeCache);
}

function getOrCreateVapidKeys(getConfig) {
  const cfg = getConfig ? getConfig() : {};
  const envPub = (cfg.vapidPublicKey || process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPriv = (cfg.vapidPrivateKey || process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (
    cfg.vapidSubject ||
    process.env.VAPID_SUBJECT ||
    'mailto:careconnect@example.com'
  ).trim();

  if (envPub && envPriv) {
    return { publicKey: envPub, privateKey: envPriv, subject };
  }

  const saved = readJsonFile(VAPID_FILE, null);
  if (saved?.publicKey && saved?.privateKey) {
    return { publicKey: saved.publicKey, privateKey: saved.privateKey, subject };
  }

  const generated = webPush.generateVAPIDKeys();
  writeJsonFile(VAPID_FILE, generated);
  return { publicKey: generated.publicKey, privateKey: generated.privateKey, subject };
}

function createSbClient(getConfig) {
  const cfg = getConfig ? getConfig() : {};
  const url = (cfg.supabaseUrl || process.env.VITE_SUPABASE_URL || '').trim();
  const key = (cfg.supabaseAnonKey || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!url || !key) return null;
  return createClient(url, key);
}

function readBodyBuffer(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function computeLocalClock(utcNow, timezoneOffsetMinutes) {
  // getTimezoneOffset() is (UTC - Local) in minutes, e.g., -330 for IST UTC+5:30.
  const offset = typeof timezoneOffsetMinutes === 'number' && !Number.isNaN(timezoneOffsetMinutes)
    ? timezoneOffsetMinutes
    : -330;
  const local = new Date(utcNow.getTime() - offset * 60000);
  const year = local.getUTCFullYear();
  const month = String(local.getUTCMonth() + 1).padStart(2, '0');
  const day = String(local.getUTCDate()).padStart(2, '0');
  const hours = String(local.getUTCHours()).padStart(2, '0');
  const mins = String(local.getUTCMinutes()).padStart(2, '0');
  const dayOfWeek = local.getUTCDay();
  return {
    todayStr: `${year}-${month}-${day}`,
    hhmm: `${hours}:${mins}`,
    dayOfWeek,
    triggerKey: `${year}-${month}-${day} ${hours}:${mins}`,
  };
}

function isDueAtClock(rem, clock) {
  if (!rem || rem.status !== 'upcoming') return false;
  const scheduledKey = `${clock.todayStr} ${rem.time}`;
  if (rem.lastTriggeredKey === scheduledKey || rem.lastTriggeredKey === clock.triggerKey) {
    return false;
  }

  const [ch, cm] = clock.hhmm.split(':').map(Number);
  const [rh, rm] = String(rem.time || '').split(':').map(Number);
  if (Number.isNaN(rh) || Number.isNaN(rm)) return false;
  const nowMinutes = ch * 60 + cm;
  const remMinutes = rh * 60 + rm;
  const diff = nowMinutes - remMinutes;
  if (diff < 0 || diff > 2) return false;

  const repeat = rem.repeat || 'once';
  if (repeat === 'once') return rem.date === clock.todayStr;
  if (repeat === 'daily') return rem.date <= clock.todayStr;
  if (repeat === 'weekdays') {
    return rem.date <= clock.todayStr && clock.dayOfWeek >= 1 && clock.dayOfWeek <= 5;
  }
  if (repeat === 'weekly') {
    if (rem.date > clock.todayStr) return false;
    const start = new Date(`${rem.date}T00:00:00Z`);
    return start.getUTCDay() === clock.dayOfWeek;
  }
  return false;
}

function upsertLocalSubscription(entry) {
  const idx = storeCache.subscriptions.findIndex((s) => s.endpoint === entry.endpoint);
  if (idx >= 0) {
    storeCache.subscriptions[idx] = entry;
  } else {
    storeCache.subscriptions.push(entry);
  }
  saveStore();
}

function removeLocalSubscription(endpoint) {
  storeCache.subscriptions = storeCache.subscriptions.filter((s) => s.endpoint !== endpoint);
  saveStore();
}

function upsertLocalReminder(rem) {
  if (!rem?.id) return;
  const idx = storeCache.reminders.findIndex((r) => r.id === rem.id);
  if (idx >= 0) {
    storeCache.reminders[idx] = { ...storeCache.reminders[idx], ...rem };
  } else {
    storeCache.reminders.push(rem);
  }
  saveStore();
}

async function listSubscriptionsForPhone(sb, targetPhone) {
  const targetDigits = phoneDigits(targetPhone);
  if (targetDigits.length < 7) return [];

  const byEndpoint = new Map();
  for (const sub of storeCache.subscriptions) {
    if (phoneDigits(sub.phone) === targetDigits) {
      byEndpoint.set(sub.endpoint, sub);
    }
  }

  if (sb) {
    try {
      const { data, error } = await sb.from('push_subscriptions').select('*');
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          if (phoneDigits(row.phone) === targetDigits) {
            const sub = {
              userId: row.user_id || undefined,
              phone: row.phone,
              endpoint: row.endpoint,
              p256dh: row.p256dh,
              auth: row.auth,
              timezoneOffsetMinutes:
                typeof row.timezone_offset_minutes === 'number'
                  ? row.timezone_offset_minutes
                  : -330,
              updatedAt: row.updated_at,
            };
            byEndpoint.set(sub.endpoint, sub);
            upsertLocalSubscription(sub);
          }
        }
      }
    } catch {
      // Fall back to local cache
    }
  }

  return Array.from(byEndpoint.values());
}

async function sendCallPushToSubscriptions(sb, vapid, subs, reminder, opts = {}) {
  webPush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  const messagePreview =
    reminder.language === 'en'
      ? reminder.messageEn || reminder.message_en || reminder.title
      : reminder.messageTa || reminder.message_ta || reminder.messageEn || reminder.message_en || reminder.title;

  const payload = JSON.stringify({
    type: 'CARECONNECT_INCOMING_CALL',
    reminderId: reminder.id,
    title: reminder.title || 'Voice Reminder',
    memberName: reminder.memberName || reminder.member_name || 'Family Member',
    callerName: reminder.callerName || 'CareConnect',
    category: reminder.category || 'medicine',
    language: reminder.language || 'en',
    messagePreview: String(messagePreview || '').slice(0, 140),
    forceNotification: Boolean(opts.forceNotification),
  });

  let sent = 0;
  let failed = 0;

  for (const sub of subs) {
    const pushSub = {
      endpoint: sub.endpoint,
      keys: {
        p256dh: sub.p256dh,
        auth: sub.auth,
      },
    };
    try {
      await webPush.sendNotification(pushSub, payload, {
        TTL: 120,
        urgency: 'high',
      });
      sent += 1;
    } catch (err) {
      failed += 1;
      const statusCode = err?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        removeLocalSubscription(sub.endpoint);
        if (sb) {
          void sb.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
        }
      }
    }
  }

  return { sent, failed };
}

export function createPushMiddleware(getConfig) {
  return async function pushMiddleware(req, res, next) {
    const reqUrl = req.url || '';
    const [urlPath, queryStr = ''] = reqUrl.split('?');
    if (!urlPath.startsWith('/api/push/')) {
      return next();
    }

    const vapid = getOrCreateVapidKeys(getConfig);
    const sb = createSbClient(getConfig);

    try {
      if (urlPath === '/api/push/vapid-public-key' && req.method === 'GET') {
        return sendJson(res, 200, { publicKey: vapid.publicKey });
      }

      if (urlPath === '/api/push/status' && req.method === 'GET') {
        const params = new URLSearchParams(queryStr);
        const phone = params.get('phone') || '';
        const subs = phone ? await listSubscriptionsForPhone(sb, phone) : [];
        return sendJson(res, 200, {
          supported: true,
          publicKey: vapid.publicKey,
          subscribed: subs.length > 0,
          deviceCount: subs.length,
        });
      }

      if (urlPath === '/api/push/subscribe' && req.method === 'POST') {
        const raw = await readBodyBuffer(req);
        const body = JSON.parse(raw.toString('utf8') || '{}');
        const { phone, userId, subscription, timezoneOffsetMinutes } = body;
        const endpoint = subscription?.endpoint;
        const p256dh = subscription?.keys?.p256dh;
        const auth = subscription?.keys?.auth;

        if (!phone || !endpoint || !p256dh || !auth) {
          return sendJson(res, 400, { error: 'Phone and valid PushSubscription are required.' });
        }

        const entry = {
          userId: userId || undefined,
          phone: String(phone).trim(),
          endpoint: String(endpoint),
          p256dh: String(p256dh),
          auth: String(auth),
          timezoneOffsetMinutes:
            typeof timezoneOffsetMinutes === 'number' ? timezoneOffsetMinutes : -330,
          userAgent: String(req.headers['user-agent'] || '').slice(0, 200),
          updatedAt: new Date().toISOString(),
        };

        upsertLocalSubscription(entry);

        if (sb) {
          await sb
            .from('push_subscriptions')
            .upsert(
              {
                user_id: entry.userId || null,
                phone: entry.phone,
                endpoint: entry.endpoint,
                p256dh: entry.p256dh,
                auth: entry.auth,
                timezone_offset_minutes: entry.timezoneOffsetMinutes,
                user_agent: entry.userAgent,
                updated_at: entry.updatedAt,
              },
              { onConflict: 'endpoint' },
            )
            .catch(() => {});
        }

        const subs = await listSubscriptionsForPhone(sb, entry.phone);
        return sendJson(res, 200, { ok: true, deviceCount: subs.length });
      }

      if (urlPath === '/api/push/unsubscribe' && req.method === 'POST') {
        const raw = await readBodyBuffer(req);
        const body = JSON.parse(raw.toString('utf8') || '{}');
        const endpoint = String(body.endpoint || '');
        if (endpoint) {
          removeLocalSubscription(endpoint);
          if (sb) {
            await sb.from('push_subscriptions').delete().eq('endpoint', endpoint).catch(() => {});
          }
        }
        return sendJson(res, 200, { ok: true });
      }

      if (urlPath === '/api/push/sync-reminders' && req.method === 'POST') {
        const raw = await readBodyBuffer(req);
        const body = JSON.parse(raw.toString('utf8') || '{}');
        if (Array.isArray(body.reminders)) {
          for (const rem of body.reminders) {
            if (rem?.id) upsertLocalReminder(rem);
          }
        }
        return sendJson(res, 200, { ok: true, count: storeCache.reminders.length });
      }

      if (urlPath === '/api/push/ring' && req.method === 'POST') {
        const raw = await readBodyBuffer(req);
        const body = JSON.parse(raw.toString('utf8') || '{}');
        const targetPhone = body.targetPhone || body.reminder?.memberPhone;
        const reminder = body.reminder || {};
        if (reminder?.id) {
          upsertLocalReminder(reminder);
        }
        const subs = await listSubscriptionsForPhone(sb, targetPhone);
        if (subs.length === 0) {
          return sendJson(res, 200, {
            ok: true,
            sent: 0,
            failed: 0,
            reason: 'no_push_subscription',
          });
        }
        const result = await sendCallPushToSubscriptions(sb, vapid, subs, reminder, {
          forceNotification: Boolean(body.forceNotification),
        });
        return sendJson(res, 200, { ok: true, ...result });
      }

      if (urlPath === '/api/push/reminder' && req.method === 'GET') {
        const params = new URLSearchParams(queryStr);
        const id = params.get('id') || '';
        if (!id) return sendJson(res, 400, { error: 'Missing id' });

        let found = storeCache.reminders.find((r) => r.id === id) || null;
        if (!found && sb) {
          const { data } = await sb.from('reminders').select('*').eq('id', id).maybeSingle();
          if (data) {
            let callerName = 'Caregiver';
            let callerAvatarUrl = '';
            if (data.user_id) {
              const { data: u } = await sb
                .from('cc_users')
                .select('name, avatar_url')
                .eq('id', data.user_id)
                .maybeSingle();
              if (u) {
                callerName = u.name || callerName;
                callerAvatarUrl = u.avatar_url || '';
              }
            }
            found = {
              id: data.id,
              userId: data.user_id,
              callerName,
              callerAvatarUrl,
              memberId: data.member_id || undefined,
              memberName: data.member_name,
              memberPhone: data.member_phone,
              title: data.title,
              messageEn: data.message_en,
              messageTa: data.message_ta,
              category: data.category,
              date: data.date,
              time: data.time,
              repeat: data.repeat,
              language: data.language,
              status: data.status,
              lastTriggeredKey: data.last_triggered_key || undefined,
              completedAt: data.completed_at || undefined,
            };
            upsertLocalReminder(found);
          }
        }
        if (!found) return sendJson(res, 404, { error: 'Reminder not found' });
        return sendJson(res, 200, { reminder: found });
      }

      if (urlPath === '/api/push/decline' && req.method === 'POST') {
        const raw = await readBodyBuffer(req);
        const body = JSON.parse(raw.toString('utf8') || '{}');
        const reminderId = String(body.reminderId || '');
        if (!reminderId) return sendJson(res, 400, { error: 'reminderId required' });

        const cached = storeCache.reminders.find((r) => r.id === reminderId);
        if (cached) {
          cached.status = 'missed';
          saveStore();
        }
        if (sb) {
          const { data: rem } = await sb
            .from('reminders')
            .select('*')
            .eq('id', reminderId)
            .maybeSingle();
          await sb.from('reminders').update({ status: 'missed' }).eq('id', reminderId).catch(() => {});
          if (rem?.user_id) {
            await sb
              .from('call_logs')
              .insert({
                user_id: rem.user_id,
                reminder_id: rem.id,
                title: rem.title,
                member_name: rem.member_name,
                language: rem.language || 'en',
                outcome: 'declined',
                duration_seconds: 0,
                summary: `${rem.member_name} declined the call from lockscreen.`,
                confirmed_done: false,
              })
              .catch(() => {});
          }
        }
        return sendJson(res, 200, { ok: true });
      }

      return sendJson(res, 404, { error: 'Unknown push endpoint' });
    } catch (err) {
      return sendJson(res, 500, {
        error: err instanceof Error ? err.message : 'Push server error',
      });
    }
  };
}

export function startReminderPushScheduler(getConfig) {
  if (globalThis.__careconnectPushScheduler) return;

  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const sb = createSbClient(getConfig);
      const vapid = getOrCreateVapidKeys(getConfig);
      const now = new Date();

      const allRemindersMap = new Map();
      for (const r of storeCache.reminders) {
        if (r?.id) allRemindersMap.set(r.id, r);
      }

      const callersMap = new Map();
      if (sb) {
        try {
          const [{ data: rems }, { data: subs }, { data: users }] = await Promise.all([
            sb.from('reminders').select('*').eq('status', 'upcoming'),
            sb.from('push_subscriptions').select('*'),
            sb.from('cc_users').select('id, name, avatar_url'),
          ]);

          if (Array.isArray(users)) {
            for (const u of users) callersMap.set(u.id, u);
          }
          if (Array.isArray(subs)) {
            for (const row of subs) {
              upsertLocalSubscription({
                userId: row.user_id || undefined,
                phone: row.phone,
                endpoint: row.endpoint,
                p256dh: row.p256dh,
                auth: row.auth,
                timezoneOffsetMinutes:
                  typeof row.timezone_offset_minutes === 'number'
                    ? row.timezone_offset_minutes
                    : -330,
                updatedAt: row.updated_at,
              });
            }
          }
          if (Array.isArray(rems)) {
            for (const row of rems) {
              const caller = callersMap.get(row.user_id);
              const mapped = {
                id: row.id,
                userId: row.user_id,
                callerName: caller?.name || 'Caregiver',
                callerAvatarUrl: caller?.avatar_url || '',
                memberId: row.member_id || undefined,
                memberName: row.member_name,
                memberPhone: row.member_phone,
                title: row.title,
                messageEn: row.message_en,
                messageTa: row.message_ta,
                category: row.category,
                date: row.date,
                time: row.time,
                repeat: row.repeat,
                language: row.language,
                status: row.status,
                lastTriggeredKey: row.last_triggered_key || undefined,
              };
              allRemindersMap.set(mapped.id, mapped);
            }
          }
        } catch {
          // Continue with local cache
        }
      }

      for (const rem of allRemindersMap.values()) {
        const subs = storeCache.subscriptions.filter(
          (s) => phoneDigits(s.phone) === phoneDigits(rem.memberPhone),
        );
        if (subs.length === 0) continue;

        const tzOffset = subs[0].timezoneOffsetMinutes;
        const clock = computeLocalClock(now, tzOffset);
        if (!isDueAtClock(rem, clock)) continue;

        // Mark triggered immediately to prevent duplicate push in the same scheduled minute
        const scheduledKey = `${clock.todayStr} ${rem.time}`;
        rem.lastTriggeredKey = scheduledKey;
        upsertLocalReminder(rem);
        if (sb) {
          await sb
            .from('reminders')
            .update({ last_triggered_key: scheduledKey })
            .eq('id', rem.id)
            .catch(() => {});
        }

        await sendCallPushToSubscriptions(sb, vapid, subs, rem, { forceNotification: false });
      }
    } catch {
      // Ignore transient scheduler tick errors
    } finally {
      running = false;
    }
  };

  setTimeout(() => {
    void tick();
  }, 2000);

  globalThis.__careconnectPushScheduler = setInterval(() => {
    void tick();
  }, 15000);
}
