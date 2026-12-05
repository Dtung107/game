/**
 * 1985 NES 2A03-style 8-bit Web Audio API Synthesizer
 * Channels: Square lead/harmony, Triangle bass, Filtered Noise percussion.
 */

class RetroAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean = false;
  private bgmPlaying: boolean = false;
  private hurryUp: boolean = false;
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

  public playStageStart(): void {
    // Classic 1985 upbeat stage-intro jingle
    const melody: [number, number][] = [
      [523.25, 0.11],
      [659.25, 0.11],
      [783.99, 0.11],
      [659.25, 0.11],
      [783.99, 0.11],
      [1046.5, 0.34],
    ];
    let t = 0;
    for (const [freq, dur] of melody) {
      this.playTone(freq, freq, dur * 0.88, 'square', 0.22, t);
      this.playTone(freq / 2, freq / 2, dur * 0.88, 'triangle', 0.2, t);
      t += dur;
    }
  }

  public playStep(alt: boolean): void {
    const perfNow = performance.now();
    if (perfNow - this.lastStepSoundAt < 120) return;
    this.lastStepSoundAt = perfNow;
    this.playTone(alt ? 175 : 210, alt ? 115 : 135, 0.04, 'triangle', 0.12);
  }

  public playPlaceBomb(): void {
    this.playTone(320, 130, 0.11, 'square', 0.22);
    this.playTone(180, 95, 0.09, 'triangle', 0.18, 0.02);
  }

  public playDetonateTrigger(): void {
    this.playTone(880, 1380, 0.06, 'square', 0.2);
  }

  public playExplosion(): void {
    if (!this.ensureReady() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(75, now + 0.48);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.55, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.52);

    // Warm NES sub-bass thump
    this.playTone(140, 32, 0.34, 'triangle', 0.45);
    this.playTone(90, 26, 0.26, 'sawtooth', 0.16);
  }

  public playPowerUp(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      this.playTone(f, f, 0.07, 'square', 0.2, i * 0.05);
    });
  }

  public playEnemyKill(): void {
    this.playTone(380, 760, 0.11, 'square', 0.2);
    this.playTone(760, 1140, 0.09, 'square', 0.16, 0.07);
  }

  public playDoorUnlock(): void {
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((f, i) => {
      this.playTone(f, f, 0.1, 'square', 0.2, i * 0.065);
    });
  }

  public playPontanAlarm(): void {
    const siren: [number, number][] = [
      [880, 0.1],
      [659.25, 0.1],
      [880, 0.1],
      [659.25, 0.1],
      [1046.5, 0.22],
    ];
    let t = 0;
    for (const [f, d] of siren) {
      this.playTone(f, f, d * 0.9, 'square', 0.24, t);
      t += d;
    }
  }

  public playStageClear(): void {
    const seq: [number, number][] = [
      [523.25, 0.12],
      [659.25, 0.12],
      [783.99, 0.12],
      [1046.5, 0.22],
      [783.99, 0.12],
      [1046.5, 0.16],
      [1318.5, 0.36],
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

  public playGameOver(): void {
    const seq: [number, number][] = [
      [392.0, 0.18],
      [349.23, 0.18],
      [329.63, 0.18],
      [293.66, 0.22],
      [261.63, 0.18],
      [246.94, 0.18],
      [220.0, 0.22],
      [196.0, 0.45],
    ];
    let t = 0;
    for (const [freq, dur] of seq) {
      this.playTone(freq, freq * 0.97, dur * 0.92, 'square', 0.24, t);
      this.playTone(freq / 2, freq / 2, dur * 0.92, 'triangle', 0.22, t);
      t += dur;
    }
  }

  private readonly leadPattern: (number | null)[] = [
    523.25, null, 659.25, 783.99, 659.25, null, 523.25, 587.33,
    659.25, null, 783.99, 880.0, 783.99, null, 659.25, null,
    698.46, null, 880.0, 783.99, 659.25, null, 587.33, 523.25,
    587.33, 659.25, 587.33, 493.88, 523.25, null, null, null,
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
    196.0, 246.94, 196.0, 246.94, 130.81, 196.0, 130.81, 196.0,
    174.61, 220.0, 174.61, 220.0, 130.81, 196.0, 130.81, 196.0,
    146.83, 220.0, 146.83, 220.0, 130.81, 196.0, 130.81, 196.0,
    146.83, 196.0, 123.47, 196.0, 130.81, null, 98.0, null,
  ];

  public setHurryUp(hurry: boolean): void {
    if (this.hurryUp !== hurry) {
      this.hurryUp = hurry;
    }
  }

  public startBgm(hurry: boolean = false, delaySeconds: number = 0): void {
    this.unlock();
    this.hurryUp = hurry;
    if (this.bgmPlaying) return;
    if (!this.ctx) return;
    this.bgmPlaying = true;
    this.bgmStep = 0;
    this.nextNoteTime = this.ctx.currentTime + Math.max(0.05, delaySeconds);
    this.bgmTimer = window.setInterval(() => this.scheduleBgm(), 40);
  }

  public stopBgm(): void {
    this.bgmPlaying = false;
    this.hurryUp = false;
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private scheduleBgm(): void {
    if (!this.bgmPlaying || !this.ctx || !this.masterGain) return;
    const stepDur = this.hurryUp ? 0.112 : 0.165;
    const pitchMult = this.hurryUp ? 1.05946 : 1.0; // +1 semitone urgency when hurried

    while (this.nextNoteTime < this.ctx.currentTime + 0.15) {
      if (!this.muted && this.ctx.state === 'running') {
        const idx = this.bgmStep % this.leadPattern.length;
        const lead = this.leadPattern[idx];
        const bass = this.bassPattern[idx];
        const t = this.nextNoteTime;

        if (lead) {
          this.scheduleOsc(lead * pitchMult, stepDur * 0.78, 'square', 0.08, t);
        }
        if (bass) {
          this.scheduleOsc(bass * pitchMult, stepDur * 0.85, 'triangle', 0.125, t);
        }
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
    gain.gain.setValueAtTime(0.032, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.03);
    noise.connect(hp);
    hp.connect(gain);
    gain.connect(this.masterGain);
    noise.start(startTime);
    noise.stop(startTime + 0.035);
  }
}

export const retroAudio = new RetroAudioEngine();
