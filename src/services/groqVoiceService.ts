import { Reminder, VoiceLanguage } from '../types';

export interface VoiceTurn {
  role: 'user' | 'assistant';
  text: string;
}

export async function isGroqServerConfigured(): Promise<boolean> {
  try {
    const res = await fetch('/api/ai/status');
    if (!res.ok) return false;
    const data = (await res.json()) as { configured?: boolean };
    return Boolean(data.configured);
  } catch {
    return false;
  }
}

export async function generateHumanSpokenMessage(params: {
  reminder: Reminder;
  callerName: string;
  language: VoiceLanguage;
  history?: VoiceTurn[];
  userSaid?: string;
  isOpening?: boolean;
}): Promise<{
  reply: string;
  confirmedDone: boolean;
  needsFollowUp: boolean;
  snoozeMinutes?: number;
  reportSummary?: string;
  shouldStopListening: boolean;
}> {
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

  const data = (await response.json()) as {
    reply?: string;
    confirmedDone?: boolean;
    needsFollowUp?: boolean;
    snoozeMinutes?: number;
    reportSummary?: string;
    shouldStopListening?: boolean;
  };
  return {
    reply: (data.reply || '').trim(),
    confirmedDone: Boolean(data.confirmedDone),
    needsFollowUp: Boolean(data.needsFollowUp),
    snoozeMinutes: data.snoozeMinutes,
    reportSummary: data.reportSummary?.trim() || undefined,
    shouldStopListening: Boolean(data.shouldStopListening),
  };
}

export async function transcribeAudioWithGroq(
  audioBlob: Blob,
  language?: VoiceLanguage,
): Promise<string> {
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

  const data = (await response.json()) as { text?: string };
  return (data.text || '').trim();
}

export async function fetchHumanTtsAudioUrl(
  text: string,
  voice = 'hannah',
): Promise<{ url: string | null; unavailable?: boolean; termsUrl?: string }> {
  if (!text.trim()) return { url: null };
  try {
    const res = await fetch('/api/ai/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voice }),
    });
    if (!res.ok) {
      let termsUrl: string | undefined;
      try {
        const errData = (await res.json()) as { code?: string; termsUrl?: string };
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

export async function translateTextWithGroq(params: {
  text: string;
  targetLanguage: VoiceLanguage;
}): Promise<string> {
  if (!params.text.trim()) return params.text;
  try {
    const response = await fetch('/api/ai/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!response.ok) return params.text;
    const data = (await response.json()) as { translated?: string };
    return data.translated || params.text;
  } catch {
    return params.text;
  }
}
