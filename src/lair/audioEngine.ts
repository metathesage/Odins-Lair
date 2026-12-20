/**
 * 100% procedural Web Audio API soundscape for the Dragon Lair:
 * - Deep subterranean cavern rumble & airflow
 * - Magma hiss & torch crackle modulation
 * - Stone footstep thuds triggered during Walk exploration
 */
export class LairAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private started = false;
  private muted = true;

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (!mute && !this.started) {
      this.init();
    }
    if (this.ctx && this.masterGain) {
      if (!mute && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.masterGain.gain.setTargetAtTime(mute ? 0.0 : 0.35, this.ctx.currentTime, 0.15);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private init(): void {
    if (this.started) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = 0.0;
      master.connect(ctx.destination);
      this.masterGain = master;

      // 2-second procedural brown/pink noise loop buffer
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        output[i] = (lastOut + 0.03 * white) / 1.03;
        lastOut = output[i];
        output[i] *= 2.8;
      }

      // Layer 1: Subterranean cavern low rumble
      const rumbleSource = ctx.createBufferSource();
      rumbleSource.buffer = noiseBuffer;
      rumbleSource.loop = true;

      const rumbleFilter = ctx.createBiquadFilter();
      rumbleFilter.type = 'lowpass';
      rumbleFilter.frequency.value = 95;

      const rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 0.65;

      rumbleSource.connect(rumbleFilter);
      rumbleFilter.connect(rumbleGain);
      rumbleGain.connect(master);
      rumbleSource.start();

      // Layer 2: Magma & torch crackle hiss
      const hissSource = ctx.createBufferSource();
      hissSource.buffer = noiseBuffer;
      hissSource.loop = true;

      const hissFilter = ctx.createBiquadFilter();
      hissFilter.type = 'bandpass';
      hissFilter.frequency.value = 920;
      hissFilter.Q.value = 1.6;

      const hissGain = ctx.createGain();
      hissGain.gain.value = 0.14;

      hissSource.connect(hissFilter);
      hissFilter.connect(hissGain);
      hissGain.connect(master);
      hissSource.start();

      this.started = true;
    } catch {
      // AudioContext unavailable in restricted headless environments
    }
  }

  public triggerFootstep(): void {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(105 + Math.random() * 20, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.09);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
      this.started = false;
    }
  }
}
