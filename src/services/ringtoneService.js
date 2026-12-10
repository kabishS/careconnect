class RingtoneService {
  constructor() {
    this.ctx = null;
    this.timer = null;
    this.previewStopTimer = null;
    this.vibrateTimer = null;
    this.isPlaying = false;
  }

  ensureContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq, startOffset, duration, gainLevel = 0.14, wave = 'sine') {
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

  playPattern(ringtone) {
    switch (ringtone) {
      case 'temple_bell':
        this.playTone(528, 0.0, 1.3, 0.18, 'sine');
        this.playTone(1056, 0.0, 0.9, 0.06, 'sine');
        this.playTone(660, 0.95, 1.3, 0.16, 'sine');
        this.playTone(1320, 0.95, 0.85, 0.05, 'sine');
        break;
      case 'soft_piano':
        this.playTone(523.25, 0.0, 0.45, 0.13, 'triangle');
        this.playTone(659.25, 0.22, 0.45, 0.13, 'triangle');
        this.playTone(783.99, 0.44, 0.5, 0.13, 'triangle');
        this.playTone(987.77, 0.66, 0.7, 0.14, 'triangle');
        this.playTone(1174.66, 0.92, 0.85, 0.12, 'sine');
        break;
      case 'morning_flute':
        this.playTone(659.25, 0.0, 0.35, 0.12, 'sine');
        this.playTone(783.99, 0.3, 0.35, 0.13, 'sine');
        this.playTone(880.0, 0.6, 0.55, 0.14, 'sine');
        this.playTone(783.99, 1.1, 0.3, 0.11, 'sine');
        this.playTone(1046.5, 1.38, 0.6, 0.14, 'sine');
        break;
      case 'urgent_pulse':
        this.playTone(880.0, 0.0, 0.16, 0.22, 'triangle');
        this.playTone(1108.73, 0.18, 0.16, 0.22, 'triangle');
        this.playTone(880.0, 0.42, 0.16, 0.22, 'triangle');
        this.playTone(1108.73, 0.6, 0.22, 0.22, 'triangle');
        this.playTone(1318.51, 0.95, 0.28, 0.2, 'triangle');
        break;
      case 'marimba':
      default:
        this.playTone(587.33, 0.0, 0.24, 0.15, 'sine');
        this.playTone(739.99, 0.18, 0.24, 0.15, 'sine');
        this.playTone(880.0, 0.36, 0.28, 0.15, 'sine');
        this.playTone(1174.66, 0.56, 0.42, 0.16, 'sine');
        this.playTone(880.0, 0.92, 0.28, 0.14, 'sine');
        this.playTone(1174.66, 1.12, 0.45, 0.16, 'sine');
        break;
    }
  }

  start(ringtone = 'marimba') {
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

  preview(ringtone, onFinished) {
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

  stop() {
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

  playConnectedChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playTone(523.25, 0, 0.16, 0.12);
    this.playTone(659.25, 0.1, 0.22, 0.12);
  }
}

export const ringtoneService = new RingtoneService();
