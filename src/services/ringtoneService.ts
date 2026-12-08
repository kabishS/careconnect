import { RingtoneId } from '../types';

/**
 * Synthesizes 5 distinct incoming call ringtones using Web Audio API.
 * Works completely offline without external audio files.
 */
class RingtoneService {
  private ctx: AudioContext | null = null;
  private timer: number | null = null;
  private previewStopTimer: number | null = null;
  private vibrateTimer: number | null = null;
  private isPlaying = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    startOffset: number,
    duration: number,
    gainLevel = 0.14,
    wave: OscillatorType = 'sine',
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainLevel, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  private playPattern(ringtone: RingtoneId): void {
    switch (ringtone) {
      case 'temple_bell':
        // Resonant bell + overtone
        this.playTone(528, 0.0, 1.3, 0.18, 'sine');
        this.playTone(1056, 0.0, 0.9, 0.06, 'sine');
        this.playTone(660, 0.95, 1.3, 0.16, 'sine');
        this.playTone(1320, 0.95, 0.85, 0.05, 'sine');
        break;

      case 'soft_piano':
        // Gentle Cmaj9 arpeggio
        this.playTone(523.25, 0.0, 0.45, 0.13, 'triangle'); // C5
        this.playTone(659.25, 0.22, 0.45, 0.13, 'triangle'); // E5
        this.playTone(783.99, 0.44, 0.5, 0.13, 'triangle'); // G5
        this.playTone(987.77, 0.66, 0.7, 0.14, 'triangle'); // B5
        this.playTone(1174.66, 0.92, 0.85, 0.12, 'sine'); // D6
        break;

      case 'morning_flute':
        // Light airy flute-like cadence
        this.playTone(659.25, 0.0, 0.35, 0.12, 'sine'); // E5
        this.playTone(783.99, 0.3, 0.35, 0.13, 'sine'); // G5
        this.playTone(880.0, 0.6, 0.55, 0.14, 'sine'); // A5
        this.playTone(783.99, 1.1, 0.3, 0.11, 'sine'); // G5
        this.playTone(1046.5, 1.38, 0.6, 0.14, 'sine'); // C6
        break;

      case 'urgent_pulse':
        // Louder brisk double-ring pattern
        this.playTone(880.0, 0.0, 0.16, 0.22, 'triangle');
        this.playTone(1108.73, 0.18, 0.16, 0.22, 'triangle');
        this.playTone(880.0, 0.42, 0.16, 0.22, 'triangle');
        this.playTone(1108.73, 0.6, 0.22, 0.22, 'triangle');
        this.playTone(1318.51, 0.95, 0.28, 0.2, 'triangle');
        break;

      case 'marimba':
      default:
        // Classic WhatsApp-style ascending marimba motif
        this.playTone(587.33, 0.0, 0.24, 0.15, 'sine'); // D5
        this.playTone(739.99, 0.18, 0.24, 0.15, 'sine'); // F#5
        this.playTone(880.0, 0.36, 0.28, 0.15, 'sine'); // A5
        this.playTone(1174.66, 0.56, 0.42, 0.16, 'sine'); // D6
        this.playTone(880.0, 0.92, 0.28, 0.14, 'sine'); // A5
        this.playTone(1174.66, 1.12, 0.45, 0.16, 'sine'); // D6
        break;
    }
  }

  start(ringtone: RingtoneId = 'marimba'): void {
    this.stop();
    this.isPlaying = true;
    const ctx = this.ensureContext();
    if (ctx) {
      this.playPattern(ringtone);
      this.timer = window.setInterval(() => {
        if (!this.isPlaying) return;
        this.playPattern(ringtone);
      }, 2600);
    }

    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([350, 250, 350]);
        this.vibrateTimer = window.setInterval(() => {
          if (!this.isPlaying) return;
          navigator.vibrate([350, 250, 350]);
        }, 2600);
      } catch {
        // Ignore vibration permission errors
      }
    }
  }

  preview(ringtone: RingtoneId, onFinished?: () => void): void {
    this.stop();
    this.isPlaying = true;
    const ctx = this.ensureContext();
    if (ctx) {
      this.playPattern(ringtone);
    }
    this.previewStopTimer = window.setTimeout(() => {
      this.stop();
      onFinished?.();
    }, 2200);
  }

  stop(): void {
    this.isPlaying = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    if (this.previewStopTimer !== null) {
      window.clearTimeout(this.previewStopTimer);
      this.previewStopTimer = null;
    }
    if (this.vibrateTimer !== null) {
      window.clearInterval(this.vibrateTimer);
      this.vibrateTimer = null;
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(0);
      } catch {
        // Ignore
      }
    }
  }

  playConnectedChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playTone(523.25, 0, 0.16, 0.12);
    this.playTone(659.25, 0.1, 0.22, 0.12);
  }
}

export const ringtoneService = new RingtoneService();
