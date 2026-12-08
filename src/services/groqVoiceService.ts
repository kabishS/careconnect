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

export async function generateCareAiReply(params: {
  reminder: Reminder;
  callerName: string;
  language: VoiceLanguage;
  history: VoiceTurn[];
  userSaid?: string;
  isOpening?: boolean;
}): Promise<{ reply: string; confirmedDone: boolean; shouldEndCall: boolean }> {
  const response = await fetch('/api/ai/reply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`AI voice error (${response.status}): ${errText}`);
  }

  return (await response.json()) as {
    reply: string;
    confirmedDone: boolean;
    shouldEndCall: boolean;
  };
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

export async function transcribeAudioWithGroq(
  audioBlob: Blob,
  language: VoiceLanguage,
): Promise<string> {
  const response = await fetch(`/api/ai/transcribe?language=${encodeURIComponent(language)}`, {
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
