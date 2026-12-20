import { AmbientScoreMood } from '../types/cinema';
import { resolveMediaUrl } from './mediaStore';

export interface WaveformData {
  peaks: number[];
  rms: number[];
  durationSec: number;
  isSynth?: boolean;
}

export interface ResampledWaveform {
  peaks: number[];
  rms: number[];
}

const DEFAULT_DECODE_BUCKETS = 320;
const waveformDataCache = new Map<string, WaveformData>();
const inflightWaves = new Map<string, Promise<WaveformData | null>>();
const failedUrls = new Set<string>();

let sharedDecodeCtx: BaseAudioContext | null = null;

function getDecodeContext(): BaseAudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedDecodeCtx) {
    if (typeof window.OfflineAudioContext !== 'undefined') {
      sharedDecodeCtx = new window.OfflineAudioContext(1, 1, 44100);
    } else {
      const AudioCtx =
        window.AudioContext ||
        (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      sharedDecodeCtx = new AudioCtx();
    }
  }
  return sharedDecodeCtx;
}

export function getCachedWaveformData(url: string): WaveformData | null {
  return waveformDataCache.get(url) ?? null;
}

export function hasWaveformFailed(url: string): boolean {
  return failedUrls.has(url);
}

/**
 * Decodes an audio or video asset once into a high-resolution Peak + RMS profile.
 * Subsequent zoom/resize operations resample cleanly from cache without re-fetching.
 */
export async function getAudioWaveformData(url: string): Promise<WaveformData | null> {
  if (!url) return null;
  const cached = waveformDataCache.get(url);
  if (cached) return cached;
  if (failedUrls.has(url)) return null;

  const inflight = inflightWaves.get(url);
  if (inflight) return inflight;

  const promise = (async (): Promise<WaveformData | null> => {
    try {
      const resolved = await resolveMediaUrl(url);
      if (!resolved) {
        failedUrls.add(url);
        return null;
      }

      const resp = await fetch(resolved);
      if (!resp.ok) {
        failedUrls.add(url);
        return null;
      }
      const buf = await resp.arrayBuffer();
      const ctx = getDecodeContext();
      if (!ctx) return null;

      const decoded = await ctx.decodeAudioData(buf);
      const numChannels = Math.min(2, decoded.numberOfChannels);
      const ch0 = decoded.getChannelData(0);
      const ch1 = numChannels > 1 ? decoded.getChannelData(1) : null;
      const totalSamples = ch0.length;

      if (totalSamples === 0) {
        failedUrls.add(url);
        return null;
      }

      // Scale bucket count to duration (min 96, max 480) for crisp zoom fidelity
      const bucketCount = Math.max(
        96,
        Math.min(480, Math.max(DEFAULT_DECODE_BUCKETS, Math.round(decoded.duration * 16)))
      );
      const blockSize = Math.max(1, Math.floor(totalSamples / bucketCount));

      const rawPeaks = new Float32Array(bucketCount);
      const rawRms = new Float32Array(bucketCount);
      let globalMax = 0.001;

      for (let i = 0; i < bucketCount; i++) {
        const start = i * blockSize;
        const end = Math.min(totalSamples, start + blockSize);
        const span = end - start;
        if (span <= 0) continue;

        // Sample up to 64 evenly spaced points per bucket for accurate peaks + speed
        const stride = Math.max(1, Math.floor(span / 64));
        let peak = 0;
        let sumSq = 0;
        let count = 0;

        for (let j = start; j < end; j += stride) {
          const sample = ch1 ? (ch0[j] + ch1[j]) * 0.5 : ch0[j];
          const abs = Math.abs(sample);
          if (abs > peak) peak = abs;
          sumSq += sample * sample;
          count++;
        }

        const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
        rawPeaks[i] = peak;
        rawRms[i] = rms;
        if (peak > globalMax) globalMax = peak;
      }

      // Normalize softly so quiet voiceovers remain readable without squashing silence
      const normFactor = globalMax > 0.02 ? 1 / globalMax : 1;
      const peaks: number[] = new Array(bucketCount);
      const rms: number[] = new Array(bucketCount);

      for (let i = 0; i < bucketCount; i++) {
        const p = Math.min(1, rawPeaks[i] * normFactor);
        const r = Math.min(p, rawRms[i] * normFactor * 1.15);
        peaks[i] = p < 0.015 ? 0.02 : p;
        rms[i] = r < 0.01 ? 0.01 : r;
      }

      const data: WaveformData = {
        peaks,
        rms,
        durationSec: decoded.duration || 0,
      };
      waveformDataCache.set(url, data);
      return data;
    } catch {
      failedUrls.add(url);
      return null;
    } finally {
      inflightWaves.delete(url);
    }
  })();

  inflightWaves.set(url, promise);
  return promise;
}

/**
 * Deterministic harmonic waveform generator for built-in A2 ambient score moods
 * so synth clips visually reflect their rhythmic/tonal energy across the ruler.
 */
export function getSynthWaveformData(
  mood: AmbientScoreMood | undefined,
  durationSec: number,
  bucketCount = 160
): WaveformData {
  const safeDur = Math.max(1, durationSec);
  const count = Math.max(48, Math.min(320, bucketCount));
  const peaks = new Array<number>(count);
  const rms = new Array<number>(count);

  const activeMood = mood && mood !== 'none' ? mood : 'ancient_drone';

  for (let i = 0; i < count; i++) {
    const t = (i / Math.max(1, count - 1)) * safeDur;
    let peak = 0.4;
    let body = 0.25;

    if (activeMood === 'tension_pulse') {
      // Rhythmic low-end pulse every ~1.2s with sharp attack & tight decay
      const beatPhase = (t % 1.2) / 1.2;
      const pulse = Math.pow(Math.max(0, 1 - beatPhase * 1.65), 1.8);
      const subPulse = Math.pow(Math.max(0, 1 - (((t + 0.6) % 1.2) / 1.2) * 2.2), 2.2) * 0.45;
      const harmonic = 0.18 + 0.12 * Math.sin(t * 7.3);
      peak = Math.min(0.95, 0.22 + pulse * 0.65 + subPulse + harmonic * 0.35);
      body = peak * 0.62;
    } else if (activeMood === 'noir_rain') {
      // Fine ambient grain texture with subtle slow gusts
      const hash = Math.sin(i * 12.9898 + safeDur * 78.233) * 43758.5453;
      const noise = hash - Math.floor(hash);
      const gust = 0.55 + 0.28 * Math.sin(t * 0.7) + 0.14 * Math.cos(t * 1.9);
      peak = Math.min(0.85, (0.28 + noise * 0.46) * gust);
      body = peak * 0.58;
    } else if (activeMood === 'horizon_strings') {
      // Wide orchestral swells building smoothly across bars
      const swell = 0.5 + 0.42 * Math.sin(t * 0.62 - 0.8) * Math.cos(t * 0.19);
      const shimmer = 0.12 * Math.sin(t * 4.7) + 0.08 * Math.cos(t * 9.1);
      peak = Math.max(0.18, Math.min(0.92, 0.26 + swell * 0.56 + shimmer));
      body = peak * 0.72;
    } else {
      // ancient_drone: deep slow resonant harmonic waves
      const drone = 0.52 + 0.32 * Math.sin(t * 0.85) + 0.16 * Math.sin(t * 2.15 + 0.6);
      const breath = 0.09 * Math.cos(t * 5.8);
      peak = Math.max(0.16, Math.min(0.88, drone * 0.76 + breath + 0.1));
      body = peak * 0.68;
    }

    peaks[i] = peak;
    rms[i] = Math.min(peak, body);
  }

  return { peaks, rms, durationSec: safeDur, isSynth: true };
}

/**
 * Resamples a slice [startFrac, endFrac] of a WaveformData buffer into exact barCount columns
 * using max-pooling for peaks (preserving sharp speech/SFX transients) and averaging for RMS.
 */
export function resampleWaveform(
  data: WaveformData,
  barCount: number,
  startFrac = 0,
  endFrac = 1
): ResampledWaveform {
  const safeBars = Math.max(1, Math.floor(barCount));
  const srcLen = data.peaks.length;
  if (srcLen === 0) {
    return { peaks: [], rms: [] };
  }

  const clampedStart = Math.max(0, Math.min(1, startFrac));
  const clampedEnd = Math.max(clampedStart + 0.0001, Math.min(1, endFrac));
  const startIdxF = clampedStart * srcLen;
  const endIdxF = clampedEnd * srcLen;
  const spanF = Math.max(1, endIdxF - startIdxF);

  const outPeaks = new Array<number>(safeBars);
  const outRms = new Array<number>(safeBars);

  for (let i = 0; i < safeBars; i++) {
    const segStart = Math.floor(startIdxF + (i / safeBars) * spanF);
    const segEnd = Math.max(
      segStart + 1,
      Math.min(srcLen, Math.ceil(startIdxF + ((i + 1) / safeBars) * spanF))
    );

    let maxPeak = 0;
    let rmsSum = 0;
    let count = 0;

    for (let j = segStart; j < segEnd; j++) {
      const p = data.peaks[j] ?? 0;
      const r = data.rms[j] ?? 0;
      if (p > maxPeak) maxPeak = p;
      rmsSum += r;
      count++;
    }

    outPeaks[i] = maxPeak;
    outRms[i] = count > 0 ? rmsSum / count : 0;
  }

  return { peaks: outPeaks, rms: outRms };
}

/**
 * Backwards-compatible peak helper.
 */
export async function getAudioWaveformPeaks(url: string, bucketCount = 44): Promise<number[]> {
  const data = await getAudioWaveformData(url);
  if (!data) return [];
  return resampleWaveform(data, bucketCount).peaks;
}
