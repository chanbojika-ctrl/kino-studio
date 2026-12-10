import { resolveMediaUrl } from './mediaStore';

const waveformCache = new Map<string, number[]>();
const inflightWaves = new Map<string, Promise<number[]>>();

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

export async function getAudioWaveformPeaks(url: string, bucketCount = 44): Promise<number[]> {
  const key = `${url}::${bucketCount}`;
  const cached = waveformCache.get(key);
  if (cached) return cached;

  const inflight = inflightWaves.get(key);
  if (inflight) return inflight;

  const p = (async () => {
    try {
      const resolved = await resolveMediaUrl(url);
      if (!resolved) return [];
      const resp = await fetch(resolved);
      const buf = await resp.arrayBuffer();
      const ctx = getDecodeContext();
      if (!ctx) return [];
      const decoded = await ctx.decodeAudioData(buf);
      const channel = decoded.getChannelData(0);
      const step = Math.max(1, Math.floor(channel.length / bucketCount));
      const peaks: number[] = [];
      let globalMax = 0.01;
      for (let i = 0; i < bucketCount; i++) {
        const start = i * step;
        const end = Math.min(channel.length, start + step);
        let peak = 0;
        const stride = Math.max(1, Math.floor((end - start) / 32));
        for (let j = start; j < end; j += stride) {
          const v = Math.abs(channel[j]);
          if (v > peak) peak = v;
        }
        if (peak > globalMax) globalMax = peak;
        peaks.push(peak);
      }
      const normalized = peaks.map((v) => Math.max(0.12, Math.min(1, v / globalMax)));
      waveformCache.set(key, normalized);
      return normalized;
    } catch {
      return [];
    } finally {
      inflightWaves.delete(key);
    }
  })();

  inflightWaves.set(key, p);
  return p;
}
