import { ClipKeyframe, KeyframeEasing, ShotClip } from '../types/cinema';

export const KEYFRAME_SNAP_TOLERANCE_SEC = 0.15;

export function applyKeyframeEasing(t: number, easing: KeyframeEasing = 'ease_in_out'): number {
  const clamped = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'linear':
      return clamped;
    case 'ease_in':
      return clamped * clamped * clamped;
    case 'ease_out':
      return 1 - Math.pow(1 - clamped, 3);
    case 'ease_in_out':
      return clamped < 0.5
        ? 4 * clamped * clamped * clamped
        : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
    case 'hold':
      return clamped >= 1 ? 1 : 0;
    default:
      return clamped;
  }
}

export function sortKeyframes(keyframes: ClipKeyframe[] | undefined): ClipKeyframe[] {
  if (!keyframes || keyframes.length === 0) return [];
  return [...keyframes].sort((a, b) => a.timeSec - b.timeSec);
}

export function evaluateKeyframeProperty(
  keyframes: ClipKeyframe[] | undefined,
  prop: 'opacity' | 'scale',
  localTime: number,
  fallbackValue: number
): number {
  if (!keyframes || keyframes.length === 0) return fallbackValue;
  const relevant = keyframes
    .filter((kf) => typeof kf[prop] === 'number' && Number.isFinite(kf[prop]))
    .sort((a, b) => a.timeSec - b.timeSec);

  if (relevant.length === 0) return fallbackValue;
  if (relevant.length === 1 || localTime <= relevant[0].timeSec) {
    return relevant[0][prop] as number;
  }
  const last = relevant[relevant.length - 1];
  if (localTime >= last.timeSec) {
    return last[prop] as number;
  }

  for (let i = 0; i < relevant.length - 1; i++) {
    const k0 = relevant[i];
    const k1 = relevant[i + 1];
    if (localTime >= k0.timeSec && localTime <= k1.timeSec) {
      const span = k1.timeSec - k0.timeSec;
      if (span <= 0.0001) return k1[prop] as number;
      const rawT = (localTime - k0.timeSec) / span;
      const eased = applyKeyframeEasing(rawT, k0.easing ?? 'ease_in_out');
      const v0 = k0[prop] as number;
      const v1 = k1[prop] as number;
      return v0 + (v1 - v0) * eased;
    }
  }

  return last[prop] as number;
}

export function evaluateClipTransform(
  clip: ShotClip,
  localTime: number
): { opacity: number; scale: number } {
  const baseOpacity = Math.max(0, Math.min(1, clip.opacity ?? 1));
  const baseScale = Math.max(0.3, Math.min(3.0, clip.zoomScale ?? 1));

  const opacity = Math.max(
    0,
    Math.min(1, evaluateKeyframeProperty(clip.keyframes, 'opacity', localTime, baseOpacity))
  );
  const scale = Math.max(
    0.3,
    Math.min(3.0, evaluateKeyframeProperty(clip.keyframes, 'scale', localTime, baseScale))
  );

  return { opacity, scale };
}

export function hasPropertyKeyframes(
  keyframes: ClipKeyframe[] | undefined,
  prop: 'opacity' | 'scale'
): boolean {
  if (!keyframes) return false;
  return keyframes.some((kf) => typeof kf[prop] === 'number' && Number.isFinite(kf[prop]));
}

export function findKeyframeNearTime(
  keyframes: ClipKeyframe[] | undefined,
  timeSec: number,
  prop?: 'opacity' | 'scale',
  toleranceSec = KEYFRAME_SNAP_TOLERANCE_SEC
): ClipKeyframe | undefined {
  if (!keyframes || keyframes.length === 0) return undefined;
  let best: ClipKeyframe | undefined;
  let bestDist = toleranceSec;
  for (const kf of keyframes) {
    if (prop && typeof kf[prop] !== 'number') continue;
    const dist = Math.abs(kf.timeSec - timeSec);
    if (dist <= bestDist) {
      bestDist = dist;
      best = kf;
    }
  }
  return best;
}

export function getAdjacentKeyframes(
  keyframes: ClipKeyframe[] | undefined,
  timeSec: number,
  prop?: 'opacity' | 'scale'
): { prev?: ClipKeyframe; next?: ClipKeyframe } {
  const list = sortKeyframes(keyframes).filter((kf) => !prop || typeof kf[prop] === 'number');
  let prev: ClipKeyframe | undefined;
  let next: ClipKeyframe | undefined;
  for (const kf of list) {
    if (kf.timeSec < timeSec - 0.08) {
      prev = kf;
    } else if (kf.timeSec > timeSec + 0.08 && !next) {
      next = kf;
    }
  }
  return { prev, next };
}

export function upsertClipKeyframe(
  keyframes: ClipKeyframe[] | undefined,
  timeSec: number,
  patch: { opacity?: number; scale?: number; easing?: KeyframeEasing },
  maxDurationSec: number
): ClipKeyframe[] {
  const clampedTime = Number(Math.max(0, Math.min(maxDurationSec, timeSec)).toFixed(2));
  const list = sortKeyframes(keyframes);
  const existing = findKeyframeNearTime(list, clampedTime);

  if (existing) {
    return list
      .map((kf) =>
        kf.id === existing.id
          ? {
              ...kf,
              ...(patch.opacity !== undefined ? { opacity: Number(patch.opacity.toFixed(3)) } : {}),
              ...(patch.scale !== undefined ? { scale: Number(patch.scale.toFixed(3)) } : {}),
              ...(patch.easing !== undefined ? { easing: patch.easing } : {}),
            }
          : kf
      )
      .sort((a, b) => a.timeSec - b.timeSec);
  }

  const created: ClipKeyframe = {
    id: `kf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timeSec: clampedTime,
    ...(patch.opacity !== undefined ? { opacity: Number(patch.opacity.toFixed(3)) } : {}),
    ...(patch.scale !== undefined ? { scale: Number(patch.scale.toFixed(3)) } : {}),
    easing: patch.easing ?? 'ease_in_out',
  };

  return [...list, created].sort((a, b) => a.timeSec - b.timeSec);
}

export function removeKeyframeProperty(
  keyframes: ClipKeyframe[] | undefined,
  keyframeId: string,
  prop?: 'opacity' | 'scale'
): ClipKeyframe[] {
  if (!keyframes) return [];
  const next: ClipKeyframe[] = [];
  for (const kf of keyframes) {
    if (kf.id !== keyframeId) {
      next.push(kf);
      continue;
    }
    if (!prop) continue;
    const updated: ClipKeyframe = { ...kf };
    delete updated[prop];
    if (typeof updated.opacity === 'number' || typeof updated.scale === 'number') {
      next.push(updated);
    }
  }
  return next.sort((a, b) => a.timeSec - b.timeSec);
}

export function updateKeyframeTime(
  keyframes: ClipKeyframe[] | undefined,
  keyframeId: string,
  nextTimeSec: number,
  maxDurationSec: number
): ClipKeyframe[] {
  if (!keyframes) return [];
  const clamped = Number(Math.max(0, Math.min(maxDurationSec, nextTimeSec)).toFixed(2));
  return keyframes
    .map((kf) => (kf.id === keyframeId ? { ...kf, timeSec: clamped } : kf))
    .sort((a, b) => a.timeSec - b.timeSec);
}

export function clampKeyframesToDuration(
  keyframes: ClipKeyframe[] | undefined,
  maxDurationSec: number
): ClipKeyframe[] | undefined {
  if (!keyframes || keyframes.length === 0) return keyframes;
  return keyframes
    .map((kf) => ({
      ...kf,
      timeSec: Number(Math.max(0, Math.min(maxDurationSec, kf.timeSec)).toFixed(2)),
    }))
    .sort((a, b) => a.timeSec - b.timeSec);
}
