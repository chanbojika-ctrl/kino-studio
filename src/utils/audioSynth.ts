import { AmbientScoreMood } from '../types/cinema';

export class CinemaAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private activeInterval: number | null = null;
  private currentMood: AmbientScoreMood = 'none';

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new window.AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.4;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public setVolume(vol: number) {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(Math.max(0, Math.min(1, vol)), this.ctx.currentTime, 0.05);
    }
  }

  public startAmbient(mood: AmbientScoreMood, volume: number = 0.5) {
    if (mood === 'none') {
      this.stopAmbient();
      return;
    }
    if (this.currentMood === mood && this.activeNodes.length > 0) {
      this.setVolume(volume);
      return;
    }

    this.stopAmbient();
    const ctx = this.ensureContext();
    if (!this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(volume, ctx.currentTime, 0.25);
    this.currentMood = mood;

    if (mood === 'ancient_drone' || mood === 'horizon_strings') {
      const freqs = mood === 'ancient_drone' ? [73.42, 110.0, 146.83, 220.0] : [98.0, 146.83, 196.0, 293.66];
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = mood === 'ancient_drone' ? 420 : 680;
      filter.connect(this.masterGain);
      this.activeNodes.push(filter);

      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.value = f;
        osc.detune.value = (idx - 1.5) * 6;
        gain.gain.value = idx === 0 ? 0.22 : 0.1;

        osc.connect(gain);
        gain.connect(filter);
        osc.start();
        this.activeNodes.push(osc, gain);
      });
    } else if (mood === 'noir_rain') {
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      whiteNoise.loop = true;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.value = 950;
      bandpass.Q.value = 0.7;

      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.18;

      whiteNoise.connect(bandpass);
      bandpass.connect(rainGain);
      rainGain.connect(this.masterGain);
      whiteNoise.start();
      this.activeNodes.push(whiteNoise, bandpass, rainGain);
    } else if (mood === 'tension_pulse') {
      const bass = ctx.createOscillator();
      const bassGain = ctx.createGain();
      bass.type = 'triangle';
      bass.frequency.value = 55;
      bassGain.gain.value = 0.25;
      bass.connect(bassGain);
      bassGain.connect(this.masterGain);
      bass.start();
      this.activeNodes.push(bass, bassGain);

      this.activeInterval = window.setInterval(() => {
        if (!this.ctx || !this.masterGain) return;
        const now = this.ctx.currentTime;
        const ping = this.ctx.createOscillator();
        const pingGain = this.ctx.createGain();
        ping.type = 'sine';
        ping.frequency.setValueAtTime(220, now);
        pingGain.gain.setValueAtTime(0.001, now);
        pingGain.gain.exponentialRampToValueAtTime(0.14, now + 0.04);
        pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
        ping.connect(pingGain);
        pingGain.connect(this.masterGain);
        ping.start(now);
        ping.stop(now + 0.95);
      }, 1250);
    }
  }

  public stopAmbient() {
    if (this.activeInterval !== null) {
      window.clearInterval(this.activeInterval);
      this.activeInterval = null;
    }
    this.activeNodes.forEach((node) => {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    });
    this.activeNodes = [];
    this.currentMood = 'none';
  }
}

export const cinemaAudioEngine = new CinemaAudioEngine();
