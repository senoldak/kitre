/**
 * Procedural Web Audio foley synthesizer for subtle, tactile studio acoustics.
 * Zero external audio files — unlocks cleanly on first user gesture.
 */
export class FoleyAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private rainBuffer: AudioBuffer | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private rainMasterGain: GainNode | null = null;
  private rainDropTimer = 0;
  private splatterTimer = 0;
  private thunderTimer = 0;

  private enabled = true;
  private rainEnabled = true;
  private lastDragSoundAt = 0;

  public get isEnabled(): boolean {
    return this.enabled;
  }

  public get isRainEnabled(): boolean {
    return this.rainEnabled;
  }

  public setEnabled(value: boolean): void {
    this.enabled = value;
    if (!value) {
      this.clearPendingTimers();
    }
    this.syncRainState();
  }

  private clearPendingTimers(): void {
    if (this.splatterTimer) {
      window.clearTimeout(this.splatterTimer);
      this.splatterTimer = 0;
    }
    if (this.thunderTimer) {
      window.clearTimeout(this.thunderTimer);
      this.thunderTimer = 0;
    }
  }

  public setRainEnabled(value: boolean): void {
    this.rainEnabled = value;
    if (value && this.enabled) {
      this.ensureContext();
    }
    this.syncRainState();
  }

  /** Call on any user pointer gesture to unlock AudioContext and fade in ambient rain. */
  public unlock(): void {
    this.ensureContext();
    this.syncRainState();
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.noiseBuffer) {
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * 1.2);
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.12) * 0.5;
      }
      this.noiseBuffer = buffer;
    }

    if (!this.rainBuffer) {
      // 4-second seamlessly crossfaded warm pink-noise rain bed (100% procedural & royalty-free)
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * 4.0);
      const buf = this.ctx.createBuffer(2, len, sr);
      for (let ch = 0; ch < 2; ch++) {
        const out = buf.getChannelData(ch);
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        let b3 = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.99765 * b0 + w * 0.099046;
          b1 = 0.963 * b1 + w * 0.2965164;
          b2 = 0.57 * b2 + w * 1.0526913;
          b3 = 0.1848 * w;
          out[i] = (b0 + b1 + b2 + b3) * 0.09;
        }
        // Crossfade loop seam (last 0.15s blended with first 0.15s) for click-free infinite loop
        const seam = Math.floor(sr * 0.15);
        for (let i = 0; i < seam; i++) {
          const t = i / seam;
          out[len - seam + i] = out[len - seam + i] * (1 - t) + out[i] * t;
        }
      }
      this.rainBuffer = buf;
    }

    return this.ctx;
  }

  private syncRainState(): void {
    const shouldPlay = this.enabled && this.rainEnabled;
    if (!shouldPlay) {
      if (this.rainMasterGain && this.ctx) {
        const now = this.ctx.currentTime;
        this.rainMasterGain.gain.cancelScheduledValues(now);
        this.rainMasterGain.gain.setTargetAtTime(0.0001, now, 0.22);
      }
      if (this.rainDropTimer) {
        window.clearTimeout(this.rainDropTimer);
        this.rainDropTimer = 0;
      }
      return;
    }

    const ctx = this.ctx;
    if (!ctx || !this.rainBuffer) return;

    if (!this.rainSource) {
      const src = ctx.createBufferSource();
      src.buffer = this.rainBuffer;
      src.loop = true;

      // Muffled window-glass rain EQ: gentle low-pass + warm midrange body
      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 180;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 1150;
      lowpass.Q.value = 0.6;

      // Slow organic rain swell LFO (~12s cycle)
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.085;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 260;
      lfo.connect(lfoGain).connect(lowpass.frequency);
      lfo.start();

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);

      src.connect(highpass).connect(lowpass).connect(master).connect(ctx.destination);
      src.start();

      this.rainSource = src;
      this.rainMasterGain = master;
    }

    if (this.rainMasterGain) {
      const now = ctx.currentTime;
      this.rainMasterGain.gain.cancelScheduledValues(now);
      this.rainMasterGain.gain.setTargetAtTime(0.24, now, 0.45);
    }

    if (!this.rainDropTimer) {
      this.scheduleWindowRaindrop();
    }
  }

  private scheduleWindowRaindrop(): void {
    if (!this.enabled || !this.rainEnabled) {
      this.rainDropTimer = 0;
      return;
    }
    const delay = 140 + Math.random() * 420;
    this.rainDropTimer = window.setTimeout(() => {
      this.rainDropTimer = 0;
      this.playWindowRaindrop();
      this.scheduleWindowRaindrop();
    }, delay);
  }

  private playWindowRaindrop(): void {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || !this.rainEnabled || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const freq = 1450 + Math.random() * 1900;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.62, now + 0.04);

    const gain = ctx.createGain();
    const peak = 0.004 + Math.random() * 0.009;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = (Math.random() - 0.5) * 1.4;
      osc.connect(gain).connect(panner).connect(ctx.destination);
    } else {
      osc.connect(gain).connect(ctx.destination);
    }
    osc.start(now);
    osc.stop(now + 0.052);
  }

  /** Soft ceramic/liquid dip plop when dipping brush into a porcelain dish. */
  public playDishDip(wipedOnRim: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (wipedOnRim && this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1600, now);
      filter.Q.value = 3.2;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.15);
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340 + Math.random() * 50, now);
    osc.frequency.exponentialRampToValueAtTime(590 + Math.random() * 70, now + 0.07);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.05, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /** Gentle resonant water drop plink on the kitre surface. */
  public playDrop(oxGall: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const baseFreq = 520 - oxGall * 190 + (Math.random() - 0.5) * 70;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.65, now + 0.065);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** Horsehair brush flick + soft multi-droplet scatter. */
  public playSplatter(oxGall: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playDrop(oxGall);
    if (this.splatterTimer) {
      window.clearTimeout(this.splatterTimer);
    }
    this.splatterTimer = window.setTimeout(() => {
      this.splatterTimer = 0;
      if (this.enabled) {
        this.playDrop(Math.min(1, oxGall + 0.15));
      }
    }, 28);
  }

  /** Schedules a realistic delayed distant thunder rumble after a lightning flash. */
  public scheduleThunder(delayMs = 550 + Math.random() * 750): void {
    if (!this.enabled || !this.rainEnabled) return;
    if (this.thunderTimer) {
      window.clearTimeout(this.thunderTimer);
    }
    this.thunderTimer = window.setTimeout(() => {
      this.thunderTimer = 0;
      this.playThunder();
    }, delayMs);
  }

  public dispose(): void {
    this.enabled = false;
    this.clearPendingTimers();
    if (this.rainDropTimer) {
      window.clearTimeout(this.rainDropTimer);
      this.rainDropTimer = 0;
    }
    try {
      this.rainSource?.stop();
    } catch {
      // already stopped
    }
    this.rainSource?.disconnect();
    this.rainSource = null;
    this.rainMasterGain?.disconnect();
    this.rainMasterGain = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.noiseBuffer = null;
    this.rainBuffer = null;
  }

  /** Quiet liquid glide when dragging biz or comb through kitre water. */
  public playLiquidDrag(velocity: number): void {
    const nowMs = performance.now();
    if (nowMs - this.lastDragSoundAt < 110) return;
    this.lastDragSoundAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420 + Math.min(900, velocity * 420), now);
    filter.Q.value = 2.4;

    const gain = ctx.createGain();
    const peak = Math.min(0.038, 0.012 + velocity * 0.018);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now, Math.random() * 0.4, 0.18);
  }

  /** Fibrous cotton paper peel sound as sheet lifts off the tray edge. */
  public playPaperPeel(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.9);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 1.18);
  }

  /** Gentle tray skim sweep sound. */
  public playSkim(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(750, now);
    filter.frequency.exponentialRampToValueAtTime(260, now + 0.45);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.5);
  }

  /** Deep distant rolling thunder rumble (100% procedural Web Audio). */
  public playThunder(): void {
    if (!this.enabled || !this.rainEnabled) return;
    const ctx = this.ctx;
    if (!ctx || !this.rainBuffer || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.rainBuffer;
    src.loop = true;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(175, now);
    lowpass.frequency.exponentialRampToValueAtTime(52, now + 2.8);
    lowpass.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.42, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.9);
    gain.gain.linearRampToValueAtTime(0.28, now + 1.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);

    src.connect(lowpass).connect(gain).connect(ctx.destination);
    src.start(now, Math.random() * 1.5, 3.5);
  }

  /** Soft wooden window-pane rattle knock when a wind gust hits the glass. */
  public playWindowRattle(): void {
    if (!this.enabled || !this.rainEnabled) return;
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    const knocks = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < knocks; i++) {
      const start = now + i * (0.065 + Math.random() * 0.055);
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(220 + Math.random() * 110, start);
      filter.Q.value = 4.2;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.055 + Math.random() * 0.03, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.052);

      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(start, Math.random() * 0.3, 0.06);
    }
  }
}
