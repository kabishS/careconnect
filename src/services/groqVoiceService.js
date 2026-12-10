export async function isGroqServerConfigured() {
  try {
    const res = await fetch('/api/ai/status');
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data.configured);
  } catch {
    return false;
  }
}

export async function generateHumanSpokenMessage(params) {
  const response = await fetch('/api/ai/reply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...params,
      isOpening: params.isOpening ?? !params.userSaid,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`AI voice error (${response.status}): ${errText}`);
  }

  const data = await response.json();
  return {
    reply: (data.reply || '').trim(),
    confirmedDone: Boolean(data.confirmedDone),
    needsFollowUp: Boolean(data.needsFollowUp),
    snoozeMinutes: data.snoozeMinutes,
    reportSummary: data.reportSummary?.trim() || undefined,
    shouldStopListening: Boolean(data.shouldStopListening),
  };
}

export async function transcribeAudioWithGroq(audioBlob, language) {
  const qs = language ? `?lang=${encodeURIComponent(language)}` : '';
  const response = await fetch(`/api/ai/transcribe${qs}`, {
    method: 'POST',
    headers: {
      'Content-Type': audioBlob.type || 'audio/webm',
    },
    body: audioBlob,
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Voice transcription error (${response.status}): ${errText}`);
  }

  const data = await response.json();
  return (data.text || '').trim();
}

export async function fetchHumanTtsAudioUrl(text, voice = 'hannah') {
  if (!text.trim()) return { url: null };
  try {
    const res = await fetch('/api/ai/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voice }),
    });
    if (!res.ok) {
      let termsUrl;
      try {
        const errData = await res.json();
        if (errData?.code === 'model_terms_required') {
          termsUrl = errData.termsUrl;
        }
      } catch {
        // Ignore non-JSON error
      }
      return { url: null, unavailable: res.status === 400 || res.status === 404, termsUrl };
    }
    const blob = await res.blob();
    if (blob.size === 0) return { url: null };
    return { url: URL.createObjectURL(blob) };
  } catch {
    return { url: null };
  }
}

export async function translateTextWithGroq(params) {
  if (!params.text.trim()) return params.text;
  try {
    const response = await fetch('/api/ai/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!response.ok) return params.text;
    const data = await response.json();
    return data.translated || params.text;
  } catch {
    return params.text;
  }
}
