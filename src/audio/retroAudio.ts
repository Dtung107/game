/**
 * 8-bit Retro Chiptune & SFX Synthesizer (Web Audio API)
 * Emulates NES 2A03 channels: Square lead, Triangle bass, and Filtered Noise.
 */

class RetroAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean = false;
  private bgmPlaying: boolean = false;
  private bgmTimer: number | null = null;
  private bgmStep: number = 0;
  private nextNoteTime: number = 0;
  private lastStepSoundAt: number = 0;

  constructor() {
    try {
      const saved = localStorage.getItem('bomberman85_muted');
      if (saved === 'true') this.muted = true;
    } catch {
      // ignore storage errors
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    try {
      localStorage.setItem('bomberman85_muted', String(mute));
    } catch {
      // ignore
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.45, this.ctx.currentTime, 0.02);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const bufferSize = ctx.sampleRate * 1.0;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private ensureReady(): boolean {
    if (!this.ctx) this.unlock();
    if (!this.ctx || !this.masterGain) return false;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return !this.muted;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    startTimeOffset: number = 0
  ): void {
    if (!this.ensureReady() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime + startTimeOffset;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  public playStep(alt: boolean): void {
    const perfNow = performance.now();
    if (perfNow - this.lastStepSoundAt < 135) return;
    this.lastStepSoundAt = perfNow;
    this.playTone(alt ? 175 : 210, alt ? 115 : 135, 0.045, 'triangle', 0.14);
  }

  public playPlaceBomb(): void {
    this.playTone(320, 130, 0.11, 'square', 0.22);
    this.playTone(180, 95, 0.09, 'triangle', 0.18, 0.02);
  }

  public playDetonateTrigger(): void {
    this.playTone(880, 1320, 0.06, 'square', 0.2);
  }

  public playExplosion(): void {
    if (!this.ensureReady() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // 8-bit filtered noise burst
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(85, now + 0.45);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.55, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.5);

    // Sub punch
    this.playTone(135, 32, 0.32, 'triangle', 0.42);
    this.playTone(95, 28, 0.24, 'sawtooth', 0.18);
  }

  public playPowerUp(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.playTone(f, f, 0.075, 'square', 0.2, i * 0.055);
    });
  }

  public playEnemyKill(): void {
    this.playTone(380, 760, 0.12, 'square', 0.2);
    this.playTone(760, 1140, 0.1, 'square', 0.16, 0.08);
  }

  public playDoorUnlock(): void {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((f, i) => {
      this.playTone(f, f, 0.11, 'square', 0.2, i * 0.07);
    });
  }

  public playStageClear(): void {
    const seq: [number, number][] = [
      [523.25, 0.12],
      [659.25, 0.12],
      [783.99, 0.12],
      [1046.5, 0.22],
      [783.99, 0.12],
      [1046.5, 0.36],
    ];
    let t = 0;
    for (const [freq, dur] of seq) {
      this.playTone(freq, freq, dur * 0.9, 'square', 0.24, t);
      this.playTone(freq / 2, freq / 2, dur * 0.9, 'triangle', 0.22, t);
      t += dur;
    }
  }

  public playDeath(): void {
    const seq: [number, number][] = [
      [392.0, 0.14],
      [369.99, 0.14],
      [349.23, 0.14],
      [329.63, 0.14],
      [261.63, 0.38],
    ];
    let t = 0;
    for (const [freq, dur] of seq) {
      this.playTone(freq, freq * 0.96, dur * 0.92, 'square', 0.24, t);
      t += dur;
    }
  }

  // Cheerful 1985-style 8-bit chiptune loop (32 eighth-note steps)
  private readonly leadPattern: (number | null)[] = [
    523.25, null, 659.25, 783.99, 659.25, null, 523.25, 587.33,
    659.25, null, 783.99, 880.0, 783.99, null, 659.25, null,
    698.46, null, 880.0, 783.99, 659.25, null, 587.33, 523.25,
    587.33, 659.25, 587.33, 493.88, 523.25, null, null, null,
    // B phrase
    783.99, null, 880.0, 987.77, 1046.5, null, 880.0, 783.99,
    698.46, null, 783.99, 880.0, 783.99, null, 659.25, null,
    587.33, null, 659.25, 698.46, 783.99, null, 659.25, 587.33,
    523.25, 587.33, 659.25, 493.88, 523.25, null, 392.0, null,
  ];

  private readonly bassPattern: (number | null)[] = [
    130.81, 196.0, 130.81, 196.0, 130.81, 196.0, 130.81, 196.0,
    130.81, 196.0, 130.81, 196.0, 130.81, 196.0, 164.81, 196.0,
    174.61, 220.0, 174.61, 220.0, 130.81, 196.0, 130.81, 196.0,
    146.83, 196.0, 123.47, 196.0, 130.81, null, 130.81, null,
    // B phrase
    196.0, 246.94, 196.0, 246.94, 130.81, 196.0, 130.81, 196.0,
    174.61, 220.0, 174.61, 220.0, 130.81, 196.0, 130.81, 196.0,
    146.83, 220.0, 146.83, 220.0, 130.81, 196.0, 130.81, 196.0,
    146.83, 196.0, 123.47, 196.0, 130.81, null, 98.0, null,
  ];

  public startBgm(): void {
    this.unlock();
    if (this.bgmPlaying) return;
    if (!this.ctx) return;
    this.bgmPlaying = true;
    this.bgmStep = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.bgmTimer = window.setInterval(() => this.scheduleBgm(), 50);
  }

  public stopBgm(): void {
    this.bgmPlaying = false;
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private scheduleBgm(): void {
    if (!this.bgmPlaying || !this.ctx || !this.masterGain) return;
    const stepDur = 0.165; // ~182 eighth notes/min -> energetic 1985 arcade tempo
    while (this.nextNoteTime < this.ctx.currentTime + 0.15) {
      if (!this.muted && this.ctx.state === 'running') {
        const idx = this.bgmStep % this.leadPattern.length;
        const lead = this.leadPattern[idx];
        const bass = this.bassPattern[idx];
        const t = this.nextNoteTime;

        if (lead) {
          this.scheduleOsc(lead, stepDur * 0.78, 'square', 0.085, t);
        }
        if (bass) {
          this.scheduleOsc(bass, stepDur * 0.85, 'triangle', 0.13, t);
        }
        // Subtle 8-bit hi-hat tick on odd steps
        if (idx % 2 === 1 && this.noiseBuffer) {
          this.scheduleHat(t);
        }
      }
      this.nextNoteTime += stepDur;
      this.bgmStep++;
    }
  }

  private scheduleOsc(
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    startTime: number
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.01);
  }

  private scheduleHat(startTime: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6000;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.035, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.03);
    noise.connect(hp);
    hp.connect(gain);
    gain.connect(this.masterGain);
    noise.start(startTime);
    noise.stop(startTime + 0.035);
  }
}

export const retroAudio = new RetroAudioEngine();
