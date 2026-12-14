/**
 * Motor de áudio 100% offline usando Web Audio API.
 * Não depende de arquivos MP3 externos e funciona nativamente na WebView Android.
 */
class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('tnb_muted') === 'true';
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(value) {
    this.muted = Boolean(value);
    localStorage.setItem('tnb_muted', String(this.muted));
  }

  tone(freq, duration, type = 'sine', volume = 0.14, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  tick() {
    this.tone(880, 0.035, 'triangle', 0.09);
  }

  inicio() {
    this.tone(523.25, 0.12, 'sine', 0.12, 0);
    this.tone(659.25, 0.16, 'sine', 0.12, 0.09);
  }

  acerto() {
    this.tone(523.25, 0.13, 'triangle', 0.16, 0);
    this.tone(659.25, 0.13, 'triangle', 0.16, 0.1);
    this.tone(783.99, 0.22, 'triangle', 0.18, 0.2);
    this.tone(1046.5, 0.3, 'sine', 0.15, 0.3);
  }

  erro() {
    this.tone(240, 0.18, 'sawtooth', 0.12, 0);
    this.tone(175, 0.28, 'sawtooth', 0.13, 0.16);
  }

  repasse() {
    this.tone(440, 0.09, 'sine', 0.11, 0);
    this.tone(587.33, 0.14, 'sine', 0.11, 0.08);
  }

  urgencia() {
    this.tone(980, 0.06, 'square', 0.06);
  }

  vitoria() {
    const notas = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const tempos = [0, 0.11, 0.22, 0.34, 0.5, 0.62];
    notas.forEach((n, idx) => {
      this.tone(n, idx === notas.length - 1 ? 0.45 : 0.16, 'triangle', 0.16, tempos[idx]);
    });
  }
}

export const audioEngine = new AudioEngine();
