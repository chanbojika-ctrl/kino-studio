import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Download, Film, FileText, Captions, Loader2 } from 'lucide-react';
import { AspectRatioMode, FilmGrainConfig, FilmGrainStock, FilmProject, Language } from '../types/cinema';
import { buildClipTimeline, renderTimelineFrame } from '../utils/canvasRenderer';
import { DEFAULT_FILM_GRAIN } from '../utils/filmGrain';
import { getExportResolutionDimensions, processLogoToCanvas } from '../utils/logoProcessor';
import { preloadAllSvgStickers } from '../data/svgStickers';
import { generateSrtContent, generateVttContent } from '../utils/timecode';
import { resolveMediaUrl } from '../utils/mediaStore';

interface ExportModalProps {
  project: FilmProject;
  language: Language;
  onChangeFilmGrain?: (grain: FilmGrainConfig) => void;
  onChangeAspectRatio?: (ratio: AspectRatioMode) => void;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  project,
  language,
  onChangeFilmGrain,
  onChangeAspectRatio,
  onClose,
}) => {
  const supportsMp4 =
    typeof MediaRecorder !== 'undefined' &&
    (MediaRecorder.isTypeSupported('video/mp4;codecs=avc1,mp4a.40.2') ||
      MediaRecorder.isTypeSupported('video/mp4'));
  const [containerFormat, setContainerFormat] = useState<'webm' | 'mp4'>(supportsMp4 ? 'mp4' : 'webm');
  const [resolution, setResolution] = useState<'720p' | '1080p'>('1080p');
  const [qualityTier, setQualityTier] = useState<'standard' | 'high'>('high');
  const [platformPreset, setPlatformPreset] = useState<
    'ig_reels' | 'tiktok' | 'yt_shorts' | 'fb_feed' | 'cinema'
  >(project.aspectRatio === '9:16' ? 'ig_reels' : project.aspectRatio === '4:5' ? 'fb_feed' : 'cinema');
  const [includeAudio, setIncludeAudio] = useState(true);
  const [exportGrain, setExportGrain] = useState<FilmGrainConfig>(
    project.filmGrain ?? DEFAULT_FILM_GRAIN
  );
  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [exportExt, setExportExt] = useState<'webm' | 'mp4'>('webm');
  const [exportError, setExportError] = useState<string | null>(null);
  const cancelRef = useRef(false);

  const updateGrain = (next: FilmGrainConfig) => {
    setExportGrain(next);
    onChangeFilmGrain?.(next);
  };

  const applyPlatformPreset = (id: 'ig_reels' | 'tiktok' | 'yt_shorts' | 'fb_feed' | 'cinema') => {
    setPlatformPreset(id);
    setResolution('1080p');
    setQualityTier('high');
    if (supportsMp4) setContainerFormat('mp4');
    if (onChangeAspectRatio) {
      if (id === 'ig_reels' || id === 'tiktok' || id === 'yt_shorts') {
        onChangeAspectRatio('9:16');
      } else if (id === 'fb_feed') {
        onChangeAspectRatio('4:5');
      } else {
        onChangeAspectRatio('2.39:1');
      }
    }
  };

  const { windows, totalDuration } = useMemo(
    () => buildClipTimeline(project.clips),
    [project.clips]
  );

  const estimatedSizeMb = useMemo(() => {
    if (totalDuration <= 0) return 0;
    const videoBps =
      resolution === '1080p'
        ? qualityTier === 'high'
          ? 8_000_000
          : 5_000_000
        : qualityTier === 'high'
        ? 4_200_000
        : 2_600_000;
    const audioBps = includeAudio ? 160_000 : 0;
    return ((videoBps + audioBps) * totalDuration) / 8 / (1024 * 1024);
  }, [totalDuration, resolution, qualityTier, includeAudio]);

  useEffect(() => {
    return () => {
      if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    };
  }, [downloadUrl]);

  const handleRenderVideo = async () => {
    if (totalDuration <= 0 || windows.length === 0) return;
    cancelRef.current = false;
    setRendering(true);
    setProgress(0);
    if (downloadUrl) {
      URL.revokeObjectURL(downloadUrl);
    }
    setDownloadUrl(null);
    setExportError(null);

    let exportAudioCtx: AudioContext | null = null;
    const cache = new Map<string, HTMLImageElement | HTMLVideoElement>();
    const auxCache = new Map<string, HTMLImageElement>();

    try {
      const { w: width, h: height } = getExportResolutionDimensions(project.aspectRatio, resolution);

      const offscreen = document.createElement('canvas');
      offscreen.width = width;
      offscreen.height = height;
      const ctx = offscreen.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');

      await preloadAllSvgStickers();

      // Preload visual media & overlay elements (resolving idb:// URIs first)
      await Promise.all(
        project.clips.map(async (clip) => {
          if (clip.overlay?.url) {
            const ovUrl = clip.overlay.url;
            const resolvedOv = await resolveMediaUrl(ovUrl);
            if (resolvedOv && !auxCache.has(ovUrl)) {
              await new Promise<void>((resolve) => {
                const ovImg = new Image();
                ovImg.crossOrigin = 'anonymous';
                ovImg.onload = () => {
                  auxCache.set(ovUrl, ovImg);
                  resolve();
                };
                ovImg.onerror = () => resolve();
                ovImg.src = resolvedOv;
              });
            }
          }

          const resolvedUrl = await resolveMediaUrl(clip.mediaUrl);
          if (!resolvedUrl) return;
          await new Promise<void>((resolve) => {
            if (clip.mediaType === 'video') {
              const v = document.createElement('video');
              v.src = resolvedUrl;
              v.crossOrigin = 'anonymous';
              v.muted = true;
              v.playsInline = true;
              v.preload = 'auto';
              v.onloadeddata = () => {
                cache.set(clip.id, v);
                resolve();
              };
              v.onerror = () => resolve();
            } else {
              const img = new Image();
              img.crossOrigin = 'anonymous';
              img.src = resolvedUrl;
              img.onload = () => {
                cache.set(clip.id, img);
                resolve();
              };
              img.onerror = () => resolve();
            }
          });
        })
      );

      // Preload transparent 3D brand logo overlay if enabled on project
      let brandLogoCanvas: HTMLCanvasElement | null = null;
      if (project.brandOverlay?.enabled && project.brandOverlay.logoUrl) {
        const resolvedLogo = await resolveMediaUrl(project.brandOverlay.logoUrl);
        if (resolvedLogo) {
          brandLogoCanvas = await new Promise<HTMLCanvasElement | null>((resolve) => {
            const lImg = new Image();
            lImg.crossOrigin = 'anonymous';
            lImg.onload = () => {
              resolve(
                processLogoToCanvas(lImg, {
                  bgMode: project.brandOverlay!.bgMode,
                  threshold: project.brandOverlay!.threshold,
                  enable3D: project.brandOverlay!.enable3D,
                  depth3D: project.brandOverlay!.depth3D,
                  autoCrop: true,
                })
              );
            };
            lImg.onerror = () => resolve(null);
            lImg.src = resolvedLogo;
          });
        }
      }

      const canvasStream = offscreen.captureStream(project.fps);
      const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

      const hasNativeVideoAudio = project.clips.some(
        (c) => c.mediaType === 'video' && !c.videoMuted && (c.videoVolume ?? 1) > 0.01
      );

      // Mix A1 Voiceover/Uploaded audio, A2 Ambient Score, and Native Video Audio if enabled
      if (includeAudio && (project.audioClips.length > 0 || hasNativeVideoAudio)) {
        try {
          exportAudioCtx = new window.AudioContext();
          const dest = exportAudioCtx.createMediaStreamDestination();
          const master = exportAudioCtx.createGain();
          master.gain.value = 0.88;
          master.connect(dest);

          const startWhen = exportAudioCtx.currentTime + 0.05;

          // 1) Schedule native audio from V1 video clips
          for (const win of windows) {
            const c = win.clip;
            if (c.mediaType === 'video' && !c.videoMuted && (c.videoVolume ?? 1) > 0.01) {
              try {
                const resolvedUrl = await resolveMediaUrl(c.mediaUrl);
                if (!resolvedUrl) continue;
                const res = await fetch(resolvedUrl);
                const arrBuf = await res.arrayBuffer();
                const audioBuf = await exportAudioCtx.decodeAudioData(arrBuf);
                const src = exportAudioCtx.createBufferSource();
                src.buffer = audioBuf;
                const rate = c.playbackRate ?? 1;
                src.playbackRate.value = rate;

                const g = exportAudioCtx.createGain();
                const clipStart = startWhen + win.startSec;
                const clipEnd = clipStart + c.durationSec;
                const vol = c.videoVolume ?? 1;
                const fIn = Math.min(c.fadeInSec ?? 0, c.durationSec * 0.45);
                const fOut = Math.min(c.fadeOutSec ?? 0, c.durationSec * 0.45);

                if (fIn > 0) {
                  g.gain.setValueAtTime(0.001, clipStart);
                  g.gain.linearRampToValueAtTime(vol, clipStart + fIn);
                } else {
                  g.gain.setValueAtTime(vol, clipStart);
                }
                if (fOut > 0) {
                  g.gain.setValueAtTime(vol, Math.max(clipStart + fIn, clipEnd - fOut));
                  g.gain.linearRampToValueAtTime(0.001, clipEnd);
                }

                src.connect(g);
                g.connect(master);
                src.start(clipStart, c.trimStartSec, c.durationSec * rate);
              } catch {
                // Silent if video container lacks decodable audio track
              }
            }
          }

          // 2) Schedule decoded audio clips (A1 TTS / Uploads / Mic) with fade envelopes
          for (const ac of project.audioClips) {
            if (ac.sourceType !== 'synth' && ac.audioUrl) {
              try {
                const resolvedUrl = await resolveMediaUrl(ac.audioUrl);
                if (!resolvedUrl) continue;
                const res = await fetch(resolvedUrl);
                const arrBuf = await res.arrayBuffer();
                const audioBuf = await exportAudioCtx.decodeAudioData(arrBuf);
                const src = exportAudioCtx.createBufferSource();
                src.buffer = audioBuf;
                const g = exportAudioCtx.createGain();
                const clipStart = startWhen + ac.startTimeSec;
                const clipEnd = clipStart + ac.durationSec;
                const fIn = Math.min(ac.fadeInSec ?? 0, ac.durationSec * 0.45);
                const fOut = Math.min(ac.fadeOutSec ?? 0, ac.durationSec * 0.45);

                if (fIn > 0) {
                  g.gain.setValueAtTime(0.001, clipStart);
                  g.gain.linearRampToValueAtTime(ac.volume, clipStart + fIn);
                } else {
                  g.gain.setValueAtTime(ac.volume, clipStart);
                }
                if (fOut > 0) {
                  g.gain.setValueAtTime(ac.volume, Math.max(clipStart + fIn, clipEnd - fOut));
                  g.gain.linearRampToValueAtTime(0.001, clipEnd);
                }
                src.connect(g);
                g.connect(master);
                src.start(clipStart, 0, ac.durationSec);
              } catch {
                // Skip undecodable clip cleanly
              }
            } else if (ac.sourceType === 'synth' && ac.synthMood && ac.synthMood !== 'none') {
              const clipStart = startWhen + ac.startTimeSec;
              const clipEnd = startWhen + Math.min(totalDuration, ac.startTimeSec + ac.durationSec);
              const targetVol = ac.volume * 0.28;
              const fIn = Math.min(ac.fadeInSec ?? 0, ac.durationSec * 0.45);
              const fOut = Math.min(ac.fadeOutSec ?? 0, ac.durationSec * 0.45);
              const synthGain = exportAudioCtx.createGain();

              if (fIn > 0) {
                synthGain.gain.setValueAtTime(0.001, clipStart);
                synthGain.gain.linearRampToValueAtTime(targetVol, clipStart + fIn);
              } else {
                synthGain.gain.setValueAtTime(targetVol, clipStart);
              }
              if (fOut > 0) {
                synthGain.gain.setValueAtTime(targetVol, Math.max(clipStart + fIn, clipEnd - fOut));
                synthGain.gain.linearRampToValueAtTime(0.001, clipEnd);
              }
              synthGain.connect(master);

              if (ac.synthMood === 'noir_rain') {
                const bufLen = exportAudioCtx.sampleRate * 2;
                const nBuf = exportAudioCtx.createBuffer(1, bufLen, exportAudioCtx.sampleRate);
                const data = nBuf.getChannelData(0);
                for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;
                const noise = exportAudioCtx.createBufferSource();
                noise.buffer = nBuf;
                noise.loop = true;
                const bp = exportAudioCtx.createBiquadFilter();
                bp.type = 'bandpass';
                bp.frequency.value = 950;
                bp.Q.value = 0.7;
                noise.connect(bp);
                bp.connect(synthGain);
                noise.start(clipStart);
                noise.stop(clipEnd);
              } else {
                const freqs =
                  ac.synthMood === 'ancient_drone'
                    ? [73.42, 110.0, 146.83]
                    : ac.synthMood === 'tension_pulse'
                    ? [55.0, 110.0]
                    : [98.0, 146.83, 196.0];
                const filter = exportAudioCtx.createBiquadFilter();
                filter.type = 'lowpass';
                filter.frequency.value = ac.synthMood === 'horizon_strings' ? 680 : 460;
                filter.connect(synthGain);

                freqs.forEach((f, idx) => {
                  if (!exportAudioCtx) return;
                  const osc = exportAudioCtx.createOscillator();
                  osc.type = idx === 0 ? 'sawtooth' : 'triangle';
                  osc.frequency.value = f;
                  osc.connect(filter);
                  osc.start(clipStart);
                  osc.stop(clipEnd);
                });
              }
            }
          }

          tracks.push(...dest.stream.getAudioTracks());
        } catch {
          // Proceed with video-only stream if audio context cannot initialize
        }
      }

      const combinedStream = new MediaStream(tracks);
      let mimeType = 'video/webm';
      let chosenExt: 'webm' | 'mp4' = 'webm';

      if (containerFormat === 'mp4' && supportsMp4) {
        mimeType = MediaRecorder.isTypeSupported('video/mp4;codecs=avc1,mp4a.40.2')
          ? 'video/mp4;codecs=avc1,mp4a.40.2'
          : 'video/mp4';
        chosenExt = 'mp4';
      } else {
        mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
          ? 'video/webm;codecs=vp9,opus'
          : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';
      }

      const bitrate =
        resolution === '1080p'
          ? qualityTier === 'high'
            ? 8_000_000
            : 5_000_000
          : qualityTier === 'high'
          ? 4_200_000
          : 2_600_000;

      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: bitrate,
      });

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const stoppedPromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: mimeType }));
        };
      });

      recorder.start(250);

      // Wall-clock synchronized render loop so audio and video frames never drift
      const renderStartMs = performance.now();
      const frameIntervalMs = Math.max(16, Math.round(1000 / project.fps));

      while (true) {
        if (cancelRef.current) {
          recorder.stop();
          setRendering(false);
          return;
        }

        const elapsedSec = (performance.now() - renderStartMs) / 1000;
        const t = Math.min(totalDuration, elapsedSec);

        const activeWin = windows.find((w) => t >= w.startSec && t < w.endSec);
        cache.forEach((el, clipId) => {
          if (el instanceof HTMLVideoElement) {
            if (activeWin && activeWin.clip.id === clipId) {
              const rate = activeWin.clip.playbackRate ?? 1;
              el.playbackRate = rate;
              const targetT = Math.max(0, t - activeWin.startSec) * rate + activeWin.clip.trimStartSec;
              if (Math.abs(el.currentTime - targetT) > 0.25) {
                el.currentTime = targetT;
              }
              if (el.paused) {
                void el.play().catch(() => {});
              }
            } else if (!el.paused) {
              el.pause();
            }
          }
        });

        renderTimelineFrame({
          ctx,
          width,
          height,
          currentTime: t,
          windows,
          subtitles: project.subtitles,
          aspectRatio: project.aspectRatio,
          captionStyle: project.captionStyle ?? 'cinema_box',
          captionConfig: project.captionConfig,
          showGuides: false,
          filmGrain: exportGrain,
          fps: project.fps,
          brandLogoCanvas,
          brandLogoOptions: project.brandOverlay
            ? {
                position: project.brandOverlay.position,
                sizePct: project.brandOverlay.sizePct,
                opacity: project.brandOverlay.opacity,
              }
            : undefined,
          getMediaElement: (c) => cache.get(c.id) || null,
          getAuxImage: (url) => auxCache.get(url) || null,
        });

        setProgress(Math.min(100, Math.round((t / totalDuration) * 100)));
        if (elapsedSec >= totalDuration) break;

        await new Promise((r) => setTimeout(r, frameIntervalMs));
      }

      recorder.stop();
      const blob = await stoppedPromise;
      const url = URL.createObjectURL(blob);
      setExportExt(chosenExt);
      setDownloadUrl(url);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Video export failed in this browser.');
    } finally {
      cache.forEach((el) => {
        if (el instanceof HTMLVideoElement) el.pause();
      });
      if (exportAudioCtx) {
        void exportAudioCtx.close().catch(() => {});
      }
      setRendering(false);
    }
  };

  const handleDownloadSrt = () => {
    const srt = generateSrtContent(project.subtitles);
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.id}-subtitles.srt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadVtt = () => {
    const vtt = generateVttContent(project.subtitles);
    const blob = new Blob([vtt], { type: 'text/vtt;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.id}-subtitles.vtt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadProjectJson = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.id}-project.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-lg max-h-[92vh] flex flex-col bg-[#12141A] border border-white/12 rounded-lg overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Film className="w-4 h-4 text-amber-400" />
            <h2 className="font-display text-base font-semibold text-zinc-100">
              {language === 'km' ? 'នាំចេញភាពយន្ត និងឯកសារ' : 'Export Film & Production Files'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              cancelRef.current = true;
              onClose();
            }}
            className="p-1 text-zinc-400 hover:text-zinc-100 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="text-xs text-zinc-400 space-y-1.5 border-b border-white/8 pb-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-100 font-medium truncate">{project.title}</span>
              <span className="text-[10px] font-mono-tc text-amber-300 uppercase shrink-0">
                {(project.masterProfile ?? 'cinema_master').replace('_', ' ')}
              </span>
            </div>
            <div className="font-mono-tc tabular-nums text-[11px] text-zinc-400">
              V1: {project.clips.length} · A1/A2: {project.audioClips.length} · S1: {project.subtitles.length} · {totalDuration.toFixed(1)}s · {project.aspectRatio} · {project.fps} FPS
              {exportGrain.stock !== 'off' && exportGrain.intensity > 0
                ? ` · ${exportGrain.stock} ${exportGrain.intensity}%`
                : ''}
              {totalDuration > 0 ? ` · ~${estimatedSizeMb.toFixed(1)} MB` : ''}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-zinc-300">
              <span>{language === 'km' ? 'គំរូនាំចេញតាមបណ្ដាញ (Reels & Cinema)' : 'Delivery Preset'}</span>
              {(platformPreset === 'ig_reels' || platformPreset === 'tiktok' || platformPreset === 'yt_shorts') &&
                project.aspectRatio !== '9:16' && (
                  <span className="text-[10px] text-amber-300">
                    {language === 'km' ? 'ណែនាំ 9:16' : 'Best at 9:16'}
                  </span>
                )}
            </div>
            <div className="grid grid-cols-5 gap-1 p-0.5 rounded-md bg-[#171A22] border border-white/8">
              {([
                { id: 'ig_reels', label: 'IG Reels' },
                { id: 'tiktok', label: 'TikTok' },
                { id: 'yt_shorts', label: 'Shorts' },
                { id: 'fb_feed', label: '4:5 Feed' },
                { id: 'cinema', label: 'Cinema' },
              ] as const).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={rendering}
                  onClick={() => applyPlatformPreset(p.id)}
                  className={`py-1.5 text-[10px] font-medium rounded transition-colors whitespace-nowrap ${
                    platformPreset === p.id
                      ? 'bg-amber-400 text-zinc-950 font-semibold'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs text-zinc-300">
              {language === 'km' ? 'កម្រិតភាពច្បាស់ និងទម្រង់វីដេអូ' : 'Master Resolution & Format'}
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={rendering}
                onClick={() => setResolution('720p')}
                className={`p-3 rounded-md border text-left transition-colors ${
                  resolution === '720p'
                    ? 'bg-amber-400/15 border-amber-400 text-amber-200'
                    : 'bg-[#171A22] border-white/10 text-zinc-300'
                }`}
              >
                <div className="text-xs font-semibold">720p HD Preview</div>
                <div className="text-[11px] font-mono-tc text-zinc-400 mt-0.5 tabular-nums">
                  {(() => {
                    const d = getExportResolutionDimensions(project.aspectRatio, '720p');
                    return `${d.w}×${d.h} · Fast Render`;
                  })()}
                </div>
              </button>
              <button
                type="button"
                disabled={rendering}
                onClick={() => setResolution('1080p')}
                className={`p-3 rounded-md border text-left transition-colors ${
                  resolution === '1080p'
                    ? 'bg-amber-400/15 border-amber-400 text-amber-200'
                    : 'bg-[#171A22] border-white/10 text-zinc-300'
                }`}
              >
                <div className="text-xs font-semibold">1080p Full HD</div>
                <div className="text-[11px] font-mono-tc text-zinc-400 mt-0.5 tabular-nums">
                  {(() => {
                    const d = getExportResolutionDimensions(project.aspectRatio, '1080p');
                    return `${d.w}×${d.h} · Cinema Master`;
                  })()}
                </div>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={rendering}
                onClick={() => setContainerFormat('webm')}
                className={`px-3 py-1.5 rounded border text-xs font-mono-tc transition-colors ${
                  containerFormat === 'webm'
                    ? 'bg-[#20242E] border-amber-400/60 text-amber-200'
                    : 'bg-[#171A22] border-white/10 text-zinc-400'
                }`}
              >
                WebM (VP9 / Opus)
              </button>
              <button
                type="button"
                disabled={rendering || !supportsMp4}
                onClick={() => setContainerFormat('mp4')}
                title={supportsMp4 ? 'Native browser MP4 encoding' : 'MP4 encoding not supported in this browser'}
                className={`px-3 py-1.5 rounded border text-xs font-mono-tc transition-colors disabled:opacity-40 ${
                  containerFormat === 'mp4'
                    ? 'bg-[#20242E] border-amber-400/60 text-amber-200'
                    : 'bg-[#171A22] border-white/10 text-zinc-400'
                }`}
              >
                {supportsMp4 ? 'MP4 (H.264 / AAC)' : 'MP4 (Unsupported)'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={rendering}
                onClick={() => setQualityTier('standard')}
                className={`px-3 py-1.5 rounded border text-[11px] transition-colors ${
                  qualityTier === 'standard'
                    ? 'bg-[#20242E] border-amber-400/60 text-amber-200'
                    : 'bg-[#171A22] border-white/10 text-zinc-400'
                }`}
              >
                {language === 'km' ? 'គុណភាពមធ្យម (ទំហំតូច)' : 'Standard Bitrate'}
              </button>
              <button
                type="button"
                disabled={rendering}
                onClick={() => setQualityTier('high')}
                className={`px-3 py-1.5 rounded border text-[11px] transition-colors ${
                  qualityTier === 'high'
                    ? 'bg-[#20242E] border-amber-400/60 text-amber-200'
                    : 'bg-[#171A22] border-white/10 text-zinc-400'
                }`}
              >
                {language === 'km' ? 'គុណភាពខ្ពស់បំផុត (8 Mbps)' : 'High Bitrate (Master)'}
              </button>
            </div>
          </div>

          {/* Authentic 16mm / 35mm Film Grain Texture */}
          <div className="p-3 rounded-md bg-[#171A22] border border-white/8 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-zinc-200 font-medium">
                {language === 'km' ? 'គ្រាប់ហ្វីលភាពយន្ត (16mm / 35mm)' : 'Cinema Film Grain Overlay'}
              </span>
              <div className="flex items-center gap-0.5 p-0.5 rounded bg-[#0E1015] border border-white/8">
                {(['off', '16mm', '35mm'] as FilmGrainStock[]).map((stock) => (
                  <button
                    key={stock}
                    type="button"
                    disabled={rendering}
                    onClick={() =>
                      updateGrain({
                        ...exportGrain,
                        stock,
                        intensity:
                          stock === 'off'
                            ? exportGrain.intensity
                            : exportGrain.stock === 'off' && exportGrain.intensity < 10
                            ? 35
                            : exportGrain.intensity,
                      })
                    }
                    className={`px-2 py-0.5 text-[10px] font-mono-tc rounded transition-colors ${
                      exportGrain.stock === stock
                        ? 'bg-amber-400 text-zinc-950 font-semibold'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {stock === 'off' ? (language === 'km' ? 'បិទ' : 'Off') : stock}
                  </button>
                ))}
              </div>
            </div>

            {exportGrain.stock !== 'off' && (
              <div className="space-y-2 pt-1 border-t border-white/6">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-zinc-400">
                      <span>{language === 'km' ? 'កម្រិត' : 'Intensity'}</span>
                      <span className="font-mono-tc tabular-nums text-amber-300">
                        {exportGrain.intensity}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      disabled={rendering}
                      value={exportGrain.intensity}
                      onChange={(e) =>
                        updateGrain({ ...exportGrain, intensity: Number(e.target.value) })
                      }
                      className="w-full h-1.5 accent-amber-400 cursor-pointer"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-zinc-400">
                      <span>{language === 'km' ? 'ទំហំគ្រាប់' : 'Size'}</span>
                      <span className="font-mono-tc tabular-nums text-amber-300">
                        {(exportGrain.size ?? 1).toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.6}
                      max={1.8}
                      step={0.05}
                      disabled={rendering}
                      value={exportGrain.size ?? 1}
                      onChange={(e) =>
                        updateGrain({ ...exportGrain, size: Number(e.target.value) })
                      }
                      className="w-full h-1.5 accent-amber-400 cursor-pointer"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[11px] text-zinc-300">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={rendering}
                      checked={exportGrain.animate !== false}
                      onChange={(e) =>
                        updateGrain({ ...exportGrain, animate: e.target.checked })
                      }
                      className="rounded border-white/20 bg-[#0E1015] accent-amber-400"
                    />
                    <span>{language === 'km' ? 'ចលនាស៊ុម' : 'Animate'}</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={rendering}
                      checked={Boolean(exportGrain.colorNoise)}
                      onChange={(e) =>
                        updateGrain({ ...exportGrain, colorNoise: e.target.checked })
                      }
                      className="rounded border-white/20 bg-[#0E1015] accent-amber-400"
                    />
                    <span>{language === 'km' ? 'ពណ៌ហ្វីល' : 'Color Halide'}</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={rendering}
                      checked={Boolean(exportGrain.dustAndHair)}
                      onChange={(e) =>
                        updateGrain({ ...exportGrain, dustAndHair: e.target.checked })
                      }
                      className="rounded border-white/20 bg-[#0E1015] accent-amber-400"
                    />
                    <span>{language === 'km' ? 'ធូលីហ្វីល' : 'Dust & Flicker'}</span>
                  </label>
                </div>
              </div>
            )}
          </div>

          <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={includeAudio}
              onChange={(e) => setIncludeAudio(e.target.checked)}
              disabled={rendering}
              className="rounded border-white/20 bg-[#171A22] accent-amber-400"
            />
            <span>
              {language === 'km'
                ? 'រួមបញ្ចូលសំឡេងវីដេអូដើម (V1), Voiceover (A1) និងភ្លេង (A2)'
                : 'Mix All Audio (Native Video, A1 Voiceover & A2 Score)'}
            </span>
          </label>

          {rendering && (
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-300 flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                  <span>{language === 'km' ? 'កំពុងបង្ហាប់ស៊ុមភាពយន្ត (Synced)...' : 'Rendering synchronized timeline...'}</span>
                </span>
                <span className="font-mono-tc tabular-nums text-amber-300">{progress}%</span>
              </div>
              <div className="h-1.5 bg-[#1C2029] rounded-full overflow-hidden">
                <div
                  style={{ width: `${progress}%` }}
                  className="h-full bg-amber-400 transition-all duration-150"
                />
              </div>
            </div>
          )}

          {exportError && (
            <div className="p-3 rounded bg-red-950/60 border border-red-500/30 text-xs text-red-200">
              {exportError}
            </div>
          )}

          {downloadUrl ? (
            <a
              href={downloadUrl}
              download={`${project.id}-master-${resolution}.${exportExt}`}
              className="w-full py-2.5 px-4 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs rounded-md flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>
                {language === 'km'
                  ? `ទាញយកវីដេអូភាពយន្ត (.${exportExt})`
                  : `Download Rendered Film (.${exportExt})`}
              </span>
            </a>
          ) : rendering ? (
            <button
              type="button"
              onClick={() => {
                cancelRef.current = true;
              }}
              className="w-full py-2.5 px-4 bg-red-500/20 hover:bg-red-500/30 border border-red-400/50 text-red-200 font-semibold text-xs rounded-md flex items-center justify-center gap-2 transition-colors"
            >
              <X className="w-4 h-4" />
              <span>{language === 'km' ? 'បោះបង់ការនាំចេញ' : 'Cancel Render'}</span>
            </button>
          ) : (
            <div className="space-y-2">
              {totalDuration <= 0 && (
                <div className="text-[11px] text-amber-300/90 text-center py-1.5 px-3 rounded bg-amber-400/10 border border-amber-400/25">
                  {language === 'km'
                    ? 'សូមបន្ថែមឈុតវីដេអូ ឬរូបភាពយ៉ាងហោចណាស់ ១ ជាមុនសិនដើម្បីនាំចេញ។'
                    : 'Add at least one video clip or image to the timeline before rendering.'}
                </div>
              )}
              <button
                type="button"
                disabled={totalDuration <= 0}
                onClick={handleRenderVideo}
                className="w-full py-2.5 px-4 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 disabled:pointer-events-none text-zinc-950 font-semibold text-xs rounded-md flex items-center justify-center gap-2 transition-colors"
              >
                <Film className="w-4 h-4" />
                <span>{language === 'km' ? 'ចាប់ផ្ដើមនាំចេញវីដេអូ' : 'Render Master Video'}</span>
              </button>
            </div>
          )}

          <div className="pt-3 border-t border-white/8 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleDownloadSrt}
              className="py-2 px-2.5 bg-[#181B22] hover:bg-zinc-800 border border-white/10 rounded text-[11px] text-zinc-200 flex items-center justify-center gap-1.5 transition-colors"
            >
              <Captions className="w-3.5 h-3.5 text-zinc-400" />
              <span>.SRT</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadVtt}
              className="py-2 px-2.5 bg-[#181B22] hover:bg-zinc-800 border border-white/10 rounded text-[11px] text-zinc-200 flex items-center justify-center gap-1.5 transition-colors"
            >
              <Captions className="w-3.5 h-3.5 text-amber-400" />
              <span>.VTT</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadProjectJson}
              className="py-2 px-2.5 bg-[#181B22] hover:bg-zinc-800 border border-white/10 rounded text-[11px] text-zinc-200 flex items-center justify-center gap-1.5 transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-zinc-400" />
              <span>.JSON</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
