const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_AUDIO_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
const GROQ_TTS_URL = 'https://api.groq.com/openai/v1/audio/speech';
const GROQ_CHAT_MODEL = 'openai/gpt-oss-20b';
const GROQ_WHISPER_MODEL = 'whisper-large-v3-turbo';
const GROQ_TTS_MODEL = 'canopylabs/orpheus-v1-english';
const ALLOWED_ORPHEUS_FEMALE_VOICES = new Set(['autumn', 'diana', 'hannah']);

const LANGUAGE_INSTRUCTIONS = {
  en: {
    name: 'English',
    rule: 'Write in warm, natural everyday English.',
  },
  ta: {
    name: 'Tanglish (Tamil written in easy-to-pronounce English words)',
    rule: 'Write STRICTLY in simple, clear Tanglish using short, easy-to-pronounce words written ONLY in English letters (e.g. "Vanakkam Vimala, Kabish ungalukku tablet edukka sonnanga. Oru glass thanniyoda tablet eduthu konga."). Break long compound words with spaces so voice synthesis pronounces them naturally. NEVER use Tamil Unicode script.',
  },
  hi: {
    name: 'Hinglish (Hindi written in English letters)',
    rule: 'Write STRICTLY in Hinglish (natural spoken Hindi mixed with simple English words, written ONLY in English/Roman letters like "Namaste Vimala, Kabish ne aapko tablet lene ke liye yaad dilaya hai. Ek glass paani ke saath le lijiye."). NEVER use Devanagari/Hindi script.',
  },
  te: {
    name: 'Tenglish (Telugu written in English letters)',
    rule: 'Write STRICTLY in Tenglish (natural spoken Telugu mixed with simple English words, written ONLY in English/Roman letters like "Namaskaram Vimala, Kabish meeku tablet vesukovadaniki reminder pampincharu. Oka glass neellatho vesukondi."). NEVER use Telugu script.',
  },
  ml: {
    name: 'Manglish (Malayalam written in English letters)',
    rule: 'Write STRICTLY in Manglish (natural spoken Malayalam mixed with simple English words, written ONLY in English/Roman letters like "Namaskaram Vimala, Kabish ningalkku tablet kazhikkan reminder ayachittundu. Oru glass vellathodu koodi kazhikkoo."). NEVER use Malayalam script.',
  },
};

function cleanSpokenText(raw) {
  return String(raw || '')
    .replace(/[*_`#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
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

export function createGroqMiddleware(getApiKey) {
  return async function groqMiddleware(req, res, next) {
    const urlPath = (req.url || '').split('?')[0];
    if (!urlPath.startsWith('/api/ai/')) {
      return next();
    }

    const apiKey = (getApiKey() || '').trim();

    if (urlPath === '/api/ai/status' && req.method === 'GET') {
      return sendJson(res, 200, { configured: Boolean(apiKey) });
    }

    if (!apiKey) {
      return sendJson(res, 503, {
        error: 'GROQ_API_KEY is not configured on the server (.env).',
      });
    }

    try {
      if (urlPath === '/api/ai/reply' && req.method === 'POST') {
        const raw = await readBodyBuffer(req);
        const body = JSON.parse(raw.toString('utf8') || '{}');
        const {
          reminder = {},
          callerName = 'Family',
          language = 'en',
          history = [],
          userSaid = '',
          isOpening = true,
        } = body;

        const langCfg = LANGUAGE_INSTRUCTIONS[language] || LANGUAGE_INSTRUCTIONS.en;
        const receiverName = reminder.memberName || 'their loved one';

        const systemPrompt = [
          `You are ${callerName}'s warm, caring personal voice helper calling ${receiverName} on the phone.`,
          `Reminder title: "${reminder.title || 'Health Reminder'}" (${reminder.category || 'care'}).`,
          `Reminder message: "${reminder.messageEn || ''}".`,
          `Language requirement for "reply": ${langCfg.rule}`,
          `Sound like a real, affectionate human family member talking naturally on a phone call—never robotic templates, never markdown, emojis, bullet points, or quotation marks.`,
          isOpening
            ? `Deliver a short, warm 2-sentence spoken phone message greeting ${receiverName} by name, mentioning ${callerName} sent this reminder, and gently reminding them what to do right now.`
            : `The receiver (${receiverName}) just replied to you. Check the conversation history! NEVER repeat the reminder instruction again if you already delivered it or if they already thanked you or confirmed. If they say they finished or will do it now, reply with a short warm 1-sentence closing goodbye. If they explain a difficulty, delay, or need extra time (e.g. "the work is hard so I need extra hours", "not able now", "remind later"), reassure them kindly in 1 short sentence and tell them you will inform ${callerName}.`,
          `Respond strictly as a JSON object with keys:`,
          `- "reply": string (your short spoken response in ${langCfg.name})`,
          `- "confirmedDone": boolean (true ONLY if ${receiverName} confirmed they completed or are doing the task right now; false if they asked for extra time, could not do it, or need a follow-up)`,
          `- "needsFollowUp": boolean (true if ${receiverName} needs extra time, cannot do it now, needs help/refill, or asked to remind later)`,
          `- "snoozeMinutes": number or null (minutes if they asked to be reminded later, e.g. 15 or 60, else null)`,
          `- "reportSummary": string (a clear 1-sentence English report for ${callerName} summarizing ${receiverName}'s status, e.g. "${receiverName} needs extra hours because the work is hard." or "${receiverName} confirmed taking the tablet.")`,
        ].join(' ');

        const messages = [
          { role: 'system', content: systemPrompt },
          ...(Array.isArray(history) ? history.slice(-6) : []).map((t) => ({
            role: t.role === 'user' ? 'user' : 'assistant',
            content: String(t.text || ''),
          })),
        ];

        if (!isOpening && String(userSaid).trim()) {
          messages.push({ role: 'user', content: String(userSaid).trim() });
        } else {
          messages.push({
            role: 'user',
            content:
              'The receiver just picked up the phone call. Speak the warm human reminder message now.',
          });
        }

        const groqRes = await fetch(GROQ_CHAT_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: GROQ_CHAT_MODEL,
            reasoning_effort: 'low',
            response_format: { type: 'json_object' },
            messages,
            max_tokens: 320,
            temperature: 0.5,
          }),
        });

        if (!groqRes.ok) {
          const errText = await groqRes.text();
          return sendJson(res, groqRes.status, { error: errText });
        }

        const data = await groqRes.json();
        const rawContent = String(data?.choices?.[0]?.message?.content || '{}');
        let parsed = {};
        try {
          parsed = JSON.parse(rawContent);
        } catch {
          parsed = { reply: cleanSpokenText(rawContent) };
        }

        const reply = cleanSpokenText(parsed.reply || '') || reminder.messageEn || 'Take care!';
        const lowerUser = String(userSaid || '').toLowerCase();
        const fallbackSnoozeMatch = lowerUser.match(/(\d+)\s*(min|mins|minute|minutes)/i);
        const snoozeMinutes =
          typeof parsed.snoozeMinutes === 'number' && parsed.snoozeMinutes > 0
            ? parsed.snoozeMinutes
            : fallbackSnoozeMatch
              ? Number(fallbackSnoozeMatch[1])
              : undefined;

        const needsFollowUp =
          !isOpening &&
          (Boolean(parsed.needsFollowUp) ||
            Boolean(snoozeMinutes) ||
            /\b(not|can't|cannot|unable|later|extra|hard|difficult|finished|empty|busy|outside|need more time)\b/i.test(
              lowerUser,
            ));

        const confirmedDone =
          !isOpening && !needsFollowUp && (Boolean(parsed.confirmedDone) || !needsFollowUp);

        const reportSummary = !isOpening
          ? cleanSpokenText(parsed.reportSummary || '') ||
            `${receiverName}: ${cleanSpokenText(userSaid)}`
          : '';

        const shouldStopListening = !isOpening && (confirmedDone || needsFollowUp);

        return sendJson(res, 200, {
          reply,
          confirmedDone,
          needsFollowUp,
          snoozeMinutes,
          reportSummary,
          shouldStopListening,
        });
      }

      if (urlPath === '/api/ai/transcribe' && req.method === 'POST') {
        const raw = await readBodyBuffer(req);
        const contentType = req.headers['content-type'] || 'audio/webm';

        const formData = new FormData();
        const blob = new Blob([raw], { type: contentType });
        formData.append('file', blob, 'voice.webm');
        formData.append('model', GROQ_WHISPER_MODEL);
        formData.append('language', 'en');

        const groqRes = await fetch(GROQ_AUDIO_URL, {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}` },
          body: formData,
        });

        if (!groqRes.ok) {
          const errText = await groqRes.text();
          return sendJson(res, groqRes.status, { error: errText });
        }
        const data = await groqRes.json();
        return sendJson(res, 200, { text: String(data?.text || '').trim() });
      }

      if (urlPath === '/api/ai/tts' && req.method === 'POST') {
        const raw = await readBodyBuffer(req);
        const body = JSON.parse(raw.toString('utf8') || '{}');
        const { text = '', voice = 'hannah' } = body;
        const selectedVoice = ALLOWED_ORPHEUS_FEMALE_VOICES.has(String(voice).toLowerCase())
          ? String(voice).toLowerCase()
          : 'hannah';

        if (!String(text).trim()) {
          return sendJson(res, 400, { error: 'Text is required for TTS.' });
        }

        const ttsRes = await fetch(GROQ_TTS_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: GROQ_TTS_MODEL,
            input: cleanSpokenText(text),
            voice: selectedVoice,
            response_format: 'wav',
          }),
        });

        if (!ttsRes.ok) {
          const errText = await ttsRes.text();
          if (errText.includes('model_terms_required')) {
            return sendJson(res, 400, {
              error: errText,
              code: 'model_terms_required',
              termsUrl: 'https://console.groq.com/playground?model=canopylabs%2Forpheus-v1-english',
            });
          }
          return sendJson(res, ttsRes.status, { error: errText });
        }

        const audioBuf = Buffer.from(await ttsRes.arrayBuffer());
        res.statusCode = 200;
        res.setHeader('Content-Type', ttsRes.headers.get('content-type') || 'audio/wav');
        res.setHeader('Content-Length', String(audioBuf.length));
        return res.end(audioBuf);
      }

      if (urlPath === '/api/ai/translate' && req.method === 'POST') {
        const raw = await readBodyBuffer(req);
        const body = JSON.parse(raw.toString('utf8') || '{}');
        const { text = '', targetLanguage = 'en' } = body;
        const langCfg = LANGUAGE_INSTRUCTIONS[targetLanguage] || LANGUAGE_INSTRUCTIONS.en;

        const groqRes = await fetch(GROQ_CHAT_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: GROQ_CHAT_MODEL,
            reasoning_effort: 'low',
            messages: [
              {
                role: 'system',
                content: `Rewrite this family care phone message naturally. ${langCfg.rule} Return ONLY the spoken sentence with no quotes or extra text.`,
              },
              { role: 'user', content: String(text) },
            ],
            max_tokens: 180,
            temperature: 0.25,
          }),
        });

        if (!groqRes.ok) {
          return sendJson(res, 200, { translated: text });
        }
        const data = await groqRes.json();
        const translated = cleanSpokenText(data?.choices?.[0]?.message?.content || '') || text;
        return sendJson(res, 200, { translated });
      }

      return sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      return sendJson(res, 500, {
        error: err instanceof Error ? err.message : 'Server AI proxy error',
      });
    }
  };
}
