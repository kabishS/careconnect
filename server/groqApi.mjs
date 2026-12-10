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
    rule: 'Write STRICTLY in simple, clear conversational Tanglish using short, easy-to-pronounce words written ONLY in English letters (format example: "Romba nalla vishayam Mama, ippo oru glass thanni kudichikkonga."). Break long compound words with spaces so voice synthesis pronounces them naturally. NEVER use Tamil Unicode script.',
  },
  hi: {
    name: 'Hinglish (Hindi written in English letters)',
    rule: 'Write STRICTLY in natural spoken Hinglish mixed with simple English words, written ONLY in English/Roman letters. NEVER use Devanagari/Hindi script.',
  },
  te: {
    name: 'Tenglish (Telugu written in English letters)',
    rule: 'Write STRICTLY in natural spoken Tenglish mixed with simple English words, written ONLY in English/Roman letters. NEVER use Telugu script.',
  },
  ml: {
    name: 'Manglish (Malayalam written in English letters)',
    rule: 'Write STRICTLY in natural spoken Manglish mixed with simple English words, written ONLY in English/Roman letters. NEVER use Malayalam script.',
  },
};

function cleanSpokenText(raw) {
  return String(raw || '')
    .replace(/[*_`#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function readBodyBuffer(req, maxBytes = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large.'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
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
            : `You are in an active, natural two-way phone call with ${receiverName}. Carefully read the conversation history and respond directly to what ${receiverName} just said in 1 to 2 warm, natural sentences (acknowledge their exact answer rather than repeating earlier messages). NEVER repeat the reminder greeting or tell them again to take something they just said they already took. Track details across turns: for example, if they say they took their medicine (or "Naan tablet eduthutten"), congratulate them warmly and gently remind them to drink a full glass of water too; if they say "Okay, I'll take it", encourage them warmly; if they say "I'll take it later" or explain they need more time, respond kindly and politely ask when they plan to do it or reassure them you will inform ${callerName}. Only give a closing goodbye if they explicitly say bye or ask to hang up.`,
          `Respond strictly as a JSON object with keys:`,
          `- "reply": string (natural, warm 1-2 sentence spoken response in ${langCfg.name})`,
          `- "confirmedDone": boolean (true ONLY if ${receiverName} confirmed they completed or are actively doing the task; false if delayed, unable now, asking questions, or undecided)`,
          `- "needsFollowUp": boolean (true if ${receiverName} needs extra time, cannot do it now, needs help/refill, or asked to remind later)`,
          `- "snoozeMinutes": number or null (minutes if they asked to be reminded later, e.g. 15 or 60, else null)`,
          `- "shouldEndCall": boolean (true ONLY if ${receiverName} explicitly says goodbye / wants to hang up; false for ongoing conversation turns)`,
          `- "reportSummary": string (a clear 1-sentence English report for ${callerName} summarizing ${receiverName}'s latest status, e.g. "${receiverName} needs extra hours because the work is hard." or "${receiverName} confirmed taking the tablet.")`,
        ].join(' ');

        const trimmedHistory = Array.isArray(history) ? history.slice(-10) : [];
        const lastTurn = trimmedHistory[trimmedHistory.length - 1];
        const cleanUserSaid = String(userSaid || '').trim();
        const historyAlreadyHasLatest =
          !isOpening &&
          cleanUserSaid &&
          lastTurn?.role === 'user' &&
          String(lastTurn.text || '').trim().toLowerCase() === cleanUserSaid.toLowerCase();

        const messages = [
          { role: 'system', content: systemPrompt },
          ...trimmedHistory.map((t) => ({
            role: t.role === 'user' ? 'user' : 'assistant',
            content: String(t.text || ''),
          })),
        ];

        if (!isOpening && cleanUserSaid && !historyAlreadyHasLatest) {
          messages.push({ role: 'user', content: cleanUserSaid });
        } else if (isOpening) {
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
            max_tokens: 200,
            temperature: 0.45,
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
          !isOpening && !needsFollowUp && Boolean(parsed.confirmedDone);

        const reportSummary = !isOpening
          ? cleanSpokenText(parsed.reportSummary || '') ||
            `${receiverName}: ${cleanSpokenText(userSaid)}`
          : '';

        // Keep continuous two-way voice conversation active until the receiver explicitly ends the call
        const explicitGoodbye = /\b(bye|goodbye|hang up|end call|cut the call)\b/i.test(lowerUser);
        const shouldStopListening = !isOpening && Boolean(parsed.shouldEndCall) && explicitGoodbye;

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
        const contentType = String(req.headers['content-type'] || 'audio/webm');
        const queryIdx = (req.url || '').indexOf('?');
        const params = new URLSearchParams(queryIdx >= 0 ? (req.url || '').slice(queryIdx + 1) : '');
        const lang = (params.get('lang') || '').trim().toLowerCase();

        const ext = contentType.includes('mp4') || contentType.includes('m4a')
          ? 'mp4'
          : contentType.includes('ogg')
            ? 'ogg'
            : contentType.includes('wav')
              ? 'wav'
              : 'webm';

        const formData = new FormData();
        const blob = new Blob([raw], { type: contentType });
        formData.append('file', blob, `voice.${ext}`);
        formData.append('model', GROQ_WHISPER_MODEL);
        formData.append('response_format', 'verbose_json');
        formData.append(
          'prompt',
          'CareConnect phone call voice reply about medicine, water, daily care in English, Tamil, Tanglish, Hindi, Hinglish, Telugu, or Malayalam.',
        );
        if (lang === 'en') {
          formData.append('language', 'en');
        }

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
        const segments = Array.isArray(data?.segments) ? data.segments : [];
        const speechSegments =
          segments.length > 0
            ? segments.filter((seg) => (typeof seg.no_speech_prob === 'number' ? seg.no_speech_prob < 0.72 : true))
            : [];
        const rawText =
          segments.length > 0
            ? speechSegments.map((s) => String(s.text || '')).join(' ').trim()
            : String(data?.text || '').trim();
        return sendJson(res, 200, { text: rawText });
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
