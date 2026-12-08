const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_AUDIO_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
const GROQ_CHAT_MODEL = 'openai/gpt-oss-20b';
const GROQ_WHISPER_MODEL = 'whisper-large-v3-turbo';

const LANGUAGE_LABELS = {
  en: { label: 'English', nativeLabel: 'English' },
  ta: { label: 'Tamil', nativeLabel: 'தமிழ்' },
  hi: { label: 'Hindi', nativeLabel: 'हिन्दी' },
  te: { label: 'Telugu', nativeLabel: 'తెలుగు' },
  ml: { label: 'Malayalam', nativeLabel: 'മലയാളം' },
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
        const { reminder = {}, callerName = 'Family', language = 'en', history = [], userSaid = '', isOpening = false } = body;

        const langOpt = LANGUAGE_LABELS[language] || LANGUAGE_LABELS.en;

        const systemPrompt = [
          `You are CareConnect, a warm, caring, human-sounding family care voice assistant calling ${reminder.memberName || 'your loved one'} on behalf of ${callerName}.`,
          `Scheduled reminder: "${reminder.title || 'Health Reminder'}" (${reminder.category || 'care'}).`,
          `Reminder details: "${reminder.messageEn || ''}".`,
          `Speak STRICTLY in ${langOpt.label} (${langOpt.nativeLabel}) in natural conversational everyday speech.`,
          `Keep each reply short (1 to 2 warm spoken sentences, like a real phone call). Never use markdown, emojis, bullet points, or quotation marks.`,
          isOpening
            ? `This is the start of the call right after they answered. Greet them warmly by name, say ${callerName} asked you to check in about "${reminder.title || 'their reminder'}", and invite them to reply.`
            : `Listen to what they just said and respond naturally like a caring family helper. If they ask a question, answer kindly. If they confirm they completed it, praise them warmly, tell them you will report back to ${callerName}, and say a gentle goodbye. If they ask to wait or remind later, acknowledge kindly.`,
        ].join(' ');

        const messages = [
          { role: 'system', content: systemPrompt },
          ...(Array.isArray(history) ? history.slice(-8) : []).map((t) => ({
            role: t.role === 'user' ? 'user' : 'assistant',
            content: String(t.text || ''),
          })),
        ];

        if (!isOpening && userSaid) {
          messages.push({ role: 'user', content: String(userSaid) });
        } else if (isOpening) {
          messages.push({ role: 'user', content: '(The receiver just answered the phone call. Greet them warmly and deliver the reminder.)' });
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
            messages,
            max_tokens: 240,
            temperature: 0.6,
          }),
        });

        if (!groqRes.ok) {
          const errText = await groqRes.text();
          return sendJson(res, groqRes.status, { error: errText });
        }

        const data = await groqRes.json();
        const reply = cleanSpokenText(data?.choices?.[0]?.message?.content || '');
        const lowerUser = String(userSaid || '').toLowerCase();
        const confirmedDone =
          !isOpening &&
          (/\b(yes|done|took|taken|finished|completed|drank|ok|okay|sure|already)\b/i.test(lowerUser) ||
            /(ஆமாம்|எடுத்து|குடித்தேன்|முடிந்தது|சரி|சாப்பிட்டேன்|हाँ|ले लिया|पी लिया|అవును|వేసుకున్నాను|അതെ|കഴിച്ചു)/i.test(
              userSaid,
            ));
        const shouldEndCall =
          !isOpening &&
          confirmedDone &&
          /\b(bye|goodbye|thank|thanks|see you)\b/i.test(lowerUser);

        return sendJson(res, 200, {
          reply: reply || reminder.messageEn || 'Take care!',
          confirmedDone,
          shouldEndCall,
        });
      }

      if (urlPath === '/api/ai/translate' && req.method === 'POST') {
        const raw = await readBodyBuffer(req);
        const body = JSON.parse(raw.toString('utf8') || '{}');
        const { text = '', targetLanguage = 'en' } = body;
        const langOpt = LANGUAGE_LABELS[targetLanguage] || LANGUAGE_LABELS.en;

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
                content: `Translate the family care reminder naturally into ${langOpt.label} (${langOpt.nativeLabel}). Return ONLY the translated sentence with no quotes or extra text.`,
              },
              { role: 'user', content: String(text) },
            ],
            max_tokens: 180,
            temperature: 0.2,
          }),
        });

        if (!groqRes.ok) {
          return sendJson(res, 200, { translated: text });
        }
        const data = await groqRes.json();
        const translated = cleanSpokenText(data?.choices?.[0]?.message?.content || '') || text;
        return sendJson(res, 200, { translated });
      }

      if (urlPath === '/api/ai/transcribe' && req.method === 'POST') {
        const raw = await readBodyBuffer(req);
        const contentType = req.headers['content-type'] || 'audio/webm';
        const urlObj = new URL(req.url, 'http://localhost');
        const language = urlObj.searchParams.get('language') || 'en';

        const formData = new FormData();
        const blob = new Blob([raw], { type: contentType });
        formData.append('file', blob, 'voice.webm');
        formData.append('model', GROQ_WHISPER_MODEL);
        formData.append('language', language);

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

      return sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      return sendJson(res, 500, {
        error: err instanceof Error ? err.message : 'Server AI proxy error',
      });
    }
  };
}
