import React, { useEffect, useRef, useState } from 'react';
import { AmbientScoreMood } from '../types/cinema';
import {
  getAudioWaveformData,
  getCachedWaveformData,
  getSynthWaveformData,
  resampleWaveform,
  WaveformData,
} from '../utils/audioWaveform';

interface AudioWaveformCanvasProps {
  /** Media URL for real decoded audio/video waveform */
  audioUrl?: string;
  /** Ambient synth mood fallback for generated A2 score clips */
  synthMood?: AmbientScoreMood;
  isSynth?: boolean;
  durationSec: number;
  /** Clip-local trim window (in source seconds) for time-accurate slicing */
  sourceOffsetSec?: number;
  playbackRate?: number;
  /** Volume multiplier (0..1+) */
  volume?: number;
  muted?: boolean;
  /** Fade envelope durations in seconds */
  fadeInSec?: number;
  fadeOutSec?: number;
  /** Palette theme matching track */
  variant: 'voice' | 'score' | 'video';
  /** Compact strip mode (e.g., bottom bar of V1 video clips) */
  compact?: boolean;
  /** Clip-relative cue marker fractions (0..1) */
  cueFracs?: number[];
  /** Show subtle loading baseline while decoding */
  showEmptyLine?: boolean;
}

const PALETTE = {
  voice: {
    peak: 'rgba(110, 231, 183, 0.42)',
    rms: 'rgba(52, 211, 153, 0.86)',
    hot: 'rgba(251, 191, 36, 0.92)',
    center: 'rgba(110, 231, 183, 0.2)',
    fadeLine: 'rgba(209, 250, 229, 0.72)',
    fadeFill: 'rgba(5, 10, 12, 0.48)',
    cue: 'rgba(251, 191, 36, 0.75)',
  },
  score: {
    peak: 'rgba(165, 180, 252, 0.36)',
    rms: 'rgba(129, 140, 248, 0.78)',
    hot: 'rgba(244, 114, 182, 0.88)',
    center: 'rgba(165, 180, 252, 0.18)',
    fadeLine: 'rgba(224, 231, 255, 0.68)',
    fadeFill: 'rgba(8, 9, 16, 0.48)',
    cue: 'rgba(251, 191, 36, 0.7)',
  },
  video: {
    peak: 'rgba(251, 191, 36, 0.38)',
    rms: 'rgba(245, 158, 11, 0.72)',
    hot: 'rgba(248, 113, 113, 0.9)',
    center: 'rgba(251, 191, 36, 0.16)',
    fadeLine: 'rgba(254, 243, 199, 0.5)',
    fadeFill: 'rgba(10, 10, 12, 0.42)',
    cue: 'rgba(251, 191, 36, 0.65)',
  },
} as const;

export const AudioWaveformCanvas: React.FC<AudioWaveformCanvasProps> = ({
  audioUrl,
  synthMood,
  isSynth = false,
  durationSec,
  sourceOffsetSec = 0,
  playbackRate = 1,
  volume = 1,
  muted = false,
  fadeInSec = 0,
  fadeOutSec = 0,
  variant,
  compact = false,
  cueFracs,
  showEmptyLine = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [waveData, setWaveData] = useState<WaveformData | null>(() => {
    if (isSynth) return getSynthWaveformData(synthMood, durationSec);
    if (audioUrl) return getCachedWaveformData(audioUrl);
    return null;
  });

  // Resolve/decode waveform once per source URL or synth mood
  useEffect(() => {
    if (isSynth) {
      setWaveData(getSynthWaveformData(synthMood, durationSec));
      return;
    }
    if (!audioUrl) {
      setWaveData(null);
      return;
    }

    const cached = getCachedWaveformData(audioUrl);
    if (cached) {
      setWaveData(cached);
      return;
    }

    let cancelled = false;
    void getAudioWaveformData(audioUrl).then((data) => {
      if (!cancelled) setWaveData(data);
    });
    return () => {
      cancelled = true;
    };
  }, [audioUrl, isSynth, synthMood, durationSec]);

  // Track exact rendered pixel size so zoomed clips stay razor-sharp
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      const nextW = Math.round(rect.width);
      const nextH = Math.round(rect.height);
      setSize((prev) => (prev.w === nextW && prev.h === nextH ? prev : { w: nextW, h: nextH }));
    };

    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Paint high-DPI waveform canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.w < 4 || size.h < 4) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(size.w * dpr);
    const targetH = Math.round(size.h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);

    const pal = PALETTE[variant];
    const centerY = compact ? size.h - 2 : size.h * 0.56;
    const maxHalfH = compact ? Math.max(3, size.h - 3) : Math.max(6, size.h * 0.41);

    // Subtle 0 dB center axis line
    if (showEmptyLine) {
      ctx.fillStyle = pal.center;
      ctx.fillRect(0, Math.round(centerY), size.w, 1);
    }

    if (!waveData) {
      // Quiet dotted baseline if audio has no decodable track or is still loading
      if (!compact && showEmptyLine) {
        ctx.fillStyle = pal.center;
        for (let x = 2; x < size.w; x += 6) {
          ctx.fillRect(x, Math.round(centerY) - 1, 2, 2);
        }
      }
      return;
    }

    // Time-accurate slice fraction into source asset
    const safeClipDur = Math.max(0.1, durationSec);
    const srcDur = waveData.durationSec > 0 ? waveData.durationSec : safeClipDur;
    const rate = Math.max(0.25, playbackRate);
    const startFrac = isSynth ? 0 : Math.max(0, Math.min(0.98, sourceOffsetSec / srcDur));
    const spanFrac = isSynth ? 1 : (safeClipDur * rate) / srcDur;
    const endFrac = isSynth ? 1 : Math.min(1, startFrac + spanFrac);

    // Bar geometry: crisp 2px bars with 1px gap on regular clips, 2px step on compact
    const barStep = compact ? 3 : 3;
    const barWidth = compact ? 1.5 : 1.75;
    const totalBars = Math.max(4, Math.floor(size.w / barStep));

    // If clip extends past source duration, only draw bars up to real source end
    const activeWidthFrac =
      !isSynth && startFrac + spanFrac > 1
        ? Math.max(0.05, (1 - startFrac) / Math.max(0.001, spanFrac))
        : 1;
    const activeBars = Math.max(2, Math.round(totalBars * activeWidthFrac));

    const { peaks, rms } = resampleWaveform(waveData, activeBars, startFrac, endFrac);
    const effectiveGain = muted ? 0.06 : Math.max(0, Math.min(1.4, volume));

    const clampedFadeIn = Math.min(Math.max(0, fadeInSec), safeClipDur * 0.48);
    const clampedFadeOut = Math.min(Math.max(0, fadeOutSec), safeClipDur * 0.48);

    // Draw dual-layer Peak + RMS bars
    for (let i = 0; i < activeBars; i++) {
      const x = i * barStep + 0.5;
      const tLocal = (i / Math.max(1, totalBars)) * safeClipDur;

      let env = 1;
      if (clampedFadeIn > 0.01 && tLocal < clampedFadeIn) {
        env *= tLocal / clampedFadeIn;
      }
      if (clampedFadeOut > 0.01 && tLocal > safeClipDur - clampedFadeOut) {
        env *= Math.max(0, (safeClipDur - tLocal) / clampedFadeOut);
      }

      const peakAmp = Math.min(1, (peaks[i] ?? 0) * effectiveGain * env);
      const rmsAmp = Math.min(peakAmp, (rms[i] ?? 0) * effectiveGain * env);

      const peakH = Math.max(1, peakAmp * maxHalfH);
      const rmsH = Math.max(peakAmp > 0.02 ? 1 : 0, rmsAmp * maxHalfH);

      const isHot = !muted && (peaks[i] ?? 0) * effectiveGain * env >= 0.92;

      if (compact) {
        // Upward-only compact strip for bottom edge of V1 video clips
        ctx.fillStyle = isHot ? pal.hot : pal.peak;
        ctx.fillRect(x, centerY - peakH, barWidth, peakH);
        if (rmsH > 1.5) {
          ctx.fillStyle = isHot ? pal.hot : pal.rms;
          ctx.fillRect(x, centerY - rmsH, barWidth, rmsH);
        }
      } else {
        // Symmetrical broadcast-style waveform around center axis
        ctx.fillStyle = pal.peak;
        ctx.fillRect(x, centerY - peakH, barWidth, peakH * 2);

        if (rmsH > 0.8) {
          ctx.fillStyle = pal.rms;
          ctx.fillRect(x, centerY - rmsH, barWidth, rmsH * 2);
        }

        // Warm tip highlight on loud transients / near-clipping peaks
        if (isHot) {
          ctx.fillStyle = pal.hot;
          ctx.fillRect(x, centerY - peakH, barWidth, 2);
          ctx.fillRect(x, centerY + peakH - 2, barWidth, 2);
        }
      }
    }

    // Draw subtle clip-aligned cue ticks (timeline markers overlapping this clip)
    if (cueFracs && cueFracs.length > 0) {
      ctx.fillStyle = pal.cue;
      for (const f of cueFracs) {
        if (f <= 0 || f >= 1) continue;
        const cx = Math.round(f * size.w);
        ctx.fillRect(cx, 0, 1, size.h);
      }
    }

    // Fade-in & Fade-out shaded envelope ramps (full tracks only)
    if (!compact && (clampedFadeIn > 0.05 || clampedFadeOut > 0.05)) {
      if (clampedFadeIn > 0.05) {
        const fw = Math.min(size.w * 0.48, (clampedFadeIn / safeClipDur) * size.w);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(fw, 0);
        ctx.lineTo(0, size.h);
        ctx.closePath();
        ctx.fillStyle = pal.fadeFill;
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(0, size.h);
        ctx.lineTo(fw, 0);
        ctx.strokeStyle = pal.fadeLine;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      if (clampedFadeOut > 0.05) {
        const fw = Math.min(size.w * 0.48, (clampedFadeOut / safeClipDur) * size.w);
        const startX = size.w - fw;
        ctx.beginPath();
        ctx.moveTo(startX, 0);
        ctx.lineTo(size.w, 0);
        ctx.lineTo(size.w, size.h);
        ctx.closePath();
        ctx.fillStyle = pal.fadeFill;
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(startX, 0);
        ctx.lineTo(size.w, size.h);
        ctx.strokeStyle = pal.fadeLine;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }
    }
  }, [
    waveData,
    size.w,
    size.h,
    durationSec,
    sourceOffsetSec,
    playbackRate,
    volume,
    muted,
    fadeInSec,
    fadeOutSec,
    variant,
    compact,
    cueFracs,
    isSynth,
    showEmptyLine,
  ]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="w-full h-full block pointer-events-none"
    />
  );
};
