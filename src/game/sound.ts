/**
 * Gentle, ear-friendly Web Audio API sound synthesizer (v5).
 * Soft 25% combat volumes with zero harshness, crisp crystalline chime on Perfect Parry/Dodge.
 */
class SoundSynthesizer {
  private ctx: AudioContext | null = null;
  public muted = false;
  private lastSoundTime = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private canPlay(minGapMs = 65): boolean {
    const now = performance.now();
    if (now - this.lastSoundTime < minGapMs) return false;
    this.lastSoundTime = now;
    return true;
  }

  /** Clean, crystalline metallic chime for Perfect Parry / Né Chuẩn */
  public playParry(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const freqs = [1320, 1980, 2640];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.94, now + 0.24);

      gain.gain.setValueAtTime(idx === 0 ? 0.065 : 0.032, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.26);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);
    });
  }

  /** Soft gentle whoosh (25% volume) */
  public playSlash(heavy = false): void {
    if (!this.canPlay(90)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 210 : 320, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 95 : 140, now + (heavy ? 0.11 : 0.07));

    gain.gain.setValueAtTime(heavy ? 0.018 : 0.011, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + (heavy ? 0.12 : 0.08));

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /** Soft muted thud (25% volume, no harsh square waves) */
  public playHit(heavy = false): void {
    if (!this.canPlay(85)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 140 : 185, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + (heavy ? 0.1 : 0.06));

    gain.gain.setValueAtTime(heavy ? 0.025 : 0.015, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + (heavy ? 0.11 : 0.07));

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playDash(): void {
    if (!this.canPlay(90)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.07);

    gain.gain.setValueAtTime(0.014, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.08);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playKill(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.12);

    gain.gain.setValueAtTime(0.028, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }
}

export const soundFX = new SoundSynthesizer();
