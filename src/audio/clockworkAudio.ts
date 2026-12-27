/**
 * Pure Web Audio API procedural sound synthesizer for mechanical clockwork:
 * - Soft brass-on-brass lock clicks during part assembly
 * - Precision watchmaker escapement ticks synced to gear rotation
 * - Tactile ratchet pawl clicks during manual hand-crank winding
 * - Gentle nib-on-parchment whisper during pen-down writing
 * - Optional MediaStream audio output for baking clockwork sound into Cinema video clips
 */
export class ClockworkAudio {
  private ctx: AudioContext | null = null;
  private enabled = false;
  private tickAccumulator = 0;
  private ratchetAccumulator = 0;
  private scratchGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(on: boolean): void {
    this.enabled = on;
    if (on) {
      this.ensureContext();
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
    } else if (this.scratchGain && this.ctx) {
      this.scratchGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
  }

  /** Returns an audio MediaStream if Web Audio is active so MediaRecorder can mux sound */
  public getAudioStream(): MediaStream | null {
    if (!this.enabled) return null;
    this.ensureContext();
    return this.streamDest?.stream ?? null;
  }

  private ensureContext(): AudioContext | null {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 1.0;
      this.masterGain.connect(this.ctx.destination);

      if (typeof this.ctx.createMediaStreamDestination === 'function') {
        this.streamDest = this.ctx.createMediaStreamDestination();
        this.masterGain.connect(this.streamDest);
      }

      this.setupQuillNoise();
    }
    return this.ctx;
  }

  private setupQuillNoise(): void {
    if (!this.ctx || !this.masterGain) return;
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const bandpass = this.ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 3400;
    bandpass.Q.value = 2.6;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    noise.connect(bandpass);
    bandpass.connect(gain);
    gain.connect(this.masterGain);
    noise.start();
    this.scratchGain = gain;
  }

  /** Crisp brass seating click when an assembly part locks into position */
  public playPartLock(pitchScale = 1): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(680 * pitchScale, now);
    osc.frequency.exponentialRampToValueAtTime(220 * pitchScale, now + 0.045);

    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /** Tactile ratchet pawl click as user winds the hand crank */
  public updateManualCrank(crankDeltaRad: number, isPenDown: boolean): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    this.ratchetAccumulator += Math.abs(crankDeltaRad) * 5.2;
    if (this.ratchetAccumulator >= 1) {
      this.ratchetAccumulator -= 1;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(crankDeltaRad >= 0 ? 920 : 480, now);
      osc.frequency.exponentialRampToValueAtTime(260, now + 0.02);

      gain.gain.setValueAtTime(0.032, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.024);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.028);
    }

    if (this.scratchGain) {
      const moving = Math.abs(crankDeltaRad) > 0.002;
      const target = isPenDown && moving ? 0.02 : 0;
      this.scratchGain.gain.setTargetAtTime(target, ctx.currentTime, 0.035);
    }
  }

  /** Subtle escapement tick-tock synchronized with gear velocity */
  public updateRunning(dt: number, wheelSpeed: number, isPenDown: boolean): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    const absSpeed = Math.abs(wheelSpeed);
    if (absSpeed > 0.05) {
      this.tickAccumulator += dt * absSpeed * 6.5;
      if (this.tickAccumulator >= 1) {
        this.tickAccumulator -= 1;
        this.triggerEscapementTick(ctx);
      }
    }

    if (this.scratchGain) {
      const target = isPenDown && absSpeed > 0.05 ? 0.018 : 0;
      this.scratchGain.gain.setTargetAtTime(target, ctx.currentTime, 0.04);
    }
  }

  public silenceQuill(): void {
    if (this.scratchGain && this.ctx) {
      this.scratchGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

  private triggerEscapementTick(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1450 + Math.random() * 140, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.018);

    gain.gain.setValueAtTime(0.018, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.022);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.025);
  }
}
