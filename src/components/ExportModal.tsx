import React, { useMemo, useRef, useState } from 'react';
import { X, Download, Film, FileText, Captions, Loader2 } from 'lucide-react';
import { FilmProject, Language } from '../types/cinema';
import { buildClipTimeline, renderTimelineFrame } from '../utils/canvasRenderer';
import { generateSrtContent } from '../utils/timecode';

interface ExportModalProps {
  project: FilmProject;
  language: Language;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  project,
  language,
  onClose,
}) => {
  const [resolution, setResolution] = useState<'720p' | '1080p'>('720p');
  const [includeAudio, setIncludeAudio] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const cancelRef = useRef(false);

  const { windows, totalDuration } = useMemo(
    () => buildClipTimeline(project.clips),
    [project.clips]
  );

  const handleRenderVideo = async () => {
    if (totalDuration <= 0 || windows.length === 0) return;
    cancelRef.current = false;
    setRendering(true);
    setProgress(0);
    setDownloadUrl(null);
    setExportError(null);

    let exportAudioCtx: AudioContext | null = null;

    try {
      const isVertical = project.aspectRatio === '9:16';
      const width = isVertical
        ? resolution === '1080p'
          ? 1080
          : 720
        : resolution === '1080p'
        ? 1920
        : 1280;
      const height = isVertical
        ? resolution === '1080p'
          ? 1920
          : 1280
        : resolution === '1080p'
        ? 1080
        : 720;

      const offscreen = document.createElement('canvas');
      offscreen.width = width;
      offscreen.height = height;
      const ctx = offscreen.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');

      // Preload visual media elements
      const cache = new Map<string, HTMLImageElement | HTMLVideoElement>();
      await Promise.all(
        project.clips.map(
          (clip) =>
            new Promise<void>((resolve) => {
              if (clip.mediaType === 'video') {
                const v = document.createElement('video');
                v.src = clip.mediaUrl;
                v.crossOrigin = 'anonymous';
                v.muted = true;
                v.playsInline = true;
                v.onloadeddata = () => {
                  cache.set(clip.id, v);
                  resolve();
                };
                v.onerror = () => resolve();
              } else {
                const img = new Image();
                img.crossOrigin = 'anonymous';
                img.src = clip.mediaUrl;
                img.onload = () => {
                  cache.set(clip.id, img);
                  resolve();
                };
                img.onerror = () => resolve();
              }
            })
        )
      );

      const canvasStream = offscreen.captureStream(project.fps);
      const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

      // Mix A1 Voiceover/Uploaded audio & A2 Ambient Score if enabled
      if (includeAudio && project.audioClips.length > 0) {
        try {
          exportAudioCtx = new window.AudioContext();
          const dest = exportAudioCtx.createMediaStreamDestination();
          const master = exportAudioCtx.createGain();
          master.gain.value = 0.85;
          master.connect(dest);

          const startWhen = exportAudioCtx.currentTime + 0.05;

          // Schedule decoded audio clips (A1 TTS / Uploads)
          for (const ac of project.audioClips) {
            if (ac.sourceType !== 'synth' && ac.audioUrl) {
              try {
                const res = await fetch(ac.audioUrl);
                const arrBuf = await res.arrayBuffer();
                const audioBuf = await exportAudioCtx.decodeAudioData(arrBuf);
                const src = exportAudioCtx.createBufferSource();
                src.buffer = audioBuf;
                const g = exportAudioCtx.createGain();
                g.gain.value = ac.volume;
                src.connect(g);
                g.connect(master);
                src.start(startWhen + ac.startTimeSec, 0, ac.durationSec);
              } catch {
                // Skip undecodable clip cleanly
              }
            } else if (ac.sourceType === 'synth' && ac.synthMood && ac.synthMood !== 'none') {
              const freqs =
                ac.synthMood === 'ancient_drone'
                  ? [73.42, 110.0, 146.83]
                  : [98.0, 146.83, 196.0];
              const filter = exportAudioCtx.createBiquadFilter();
              filter.type = 'lowpass';
              filter.frequency.value = 460;
              const synthGain = exportAudioCtx.createGain();
              synthGain.gain.value = ac.volume * 0.28;
              filter.connect(synthGain);
              synthGain.connect(master);

              freqs.forEach((f, idx) => {
                if (!exportAudioCtx) return;
                const osc = exportAudioCtx.createOscillator();
                osc.type = idx === 0 ? 'sawtooth' : 'triangle';
                osc.frequency.value = f;
                osc.connect(filter);
                osc.start(startWhen + ac.startTimeSec);
                osc.stop(startWhen + Math.min(totalDuration, ac.startTimeSec + ac.durationSec));
              });
            }
          }

          tracks.push(...dest.stream.getAudioTracks());
        } catch {
          // Proceed with video-only stream if audio context cannot initialize
        }
      }

      const combinedStream = new MediaStream(tracks);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';

      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: resolution === '1080p' ? 6_000_000 : 3_200_000,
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

      const frameIntervalMs = 1000 / project.fps;
      const totalFrames = Math.ceil(totalDuration * project.fps);

      for (let f = 0; f <= totalFrames; f++) {
        if (cancelRef.current) {
          recorder.stop();
          setRendering(false);
          return;
        }
        const t = Math.min(totalDuration, f / project.fps);

        const activeWin = windows.find((w) => t >= w.startSec && t < w.endSec);
        if (activeWin && activeWin.clip.mediaType === 'video') {
          const vid = cache.get(activeWin.clip.id);
          if (vid instanceof HTMLVideoElement) {
            const rate = activeWin.clip.playbackRate ?? 1;
            vid.currentTime = Math.max(0, t - activeWin.startSec) * rate + activeWin.clip.trimStartSec;
          }
        }

        renderTimelineFrame({
          ctx,
          width,
          height,
          currentTime: t,
          windows,
          subtitles: project.subtitles,
          aspectRatio: project.aspectRatio,
          showGuides: false,
          getMediaElement: (c) => cache.get(c.id) || null,
        });

        setProgress(Math.round((f / totalFrames) * 100));
        await new Promise((r) => setTimeout(r, Math.max(16, frameIntervalMs * 0.85)));
      }

      recorder.stop();
      const blob = await stoppedPromise;
      const url = URL.createObjectURL(blob);
      setDownloadUrl(url);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Video export failed in this browser.');
    } finally {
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
      <div className="w-full max-w-lg bg-[#12141A] border border-white/12 rounded-lg overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between">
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

        <div className="p-5 space-y-5">
          <div className="text-xs text-zinc-400 space-y-1">
            <div className="text-zinc-200 font-medium">{project.title}</div>
            <div className="font-mono-tc">
              {project.clips.length} Shots · {totalDuration.toFixed(1)}s · {project.aspectRatio} · {project.fps} FPS
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs text-zinc-300">
              {language === 'km' ? 'កម្រិតភាពច្បាស់វីដេអូ (WebM)' : 'Master Video Resolution (WebM)'}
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
                <div className="text-[11px] font-mono-tc text-zinc-400 mt-0.5">Fast Render</div>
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
                <div className="text-[11px] font-mono-tc text-zinc-400 mt-0.5">High Bitrate</div>
              </button>
            </div>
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
                ? 'រួមបញ្ចូលសំឡេង AI Voiceover (A1) និងភ្លេងបរិយាកាស (A2)'
                : 'Mix Audio Tracks (A1 Voiceover & A2 Score)'}
            </span>
          </label>

          {rendering && (
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-300 flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                  <span>{language === 'km' ? 'កំពុងបង្ហាប់ស៊ុមភាពយន្ត...' : 'Rendering timeline frames...'}</span>
                </span>
                <span className="font-mono-tc text-amber-300">{progress}%</span>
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
              download={`${project.id}-${resolution}.webm`}
              className="w-full py-2.5 px-4 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs rounded-md flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>{language === 'km' ? 'ទាញយកវីដេអូភាពយន្ត (.webm)' : 'Download Rendered Film (.webm)'}</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={handleRenderVideo}
              disabled={rendering}
              className="w-full py-2.5 px-4 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-zinc-950 font-semibold text-xs rounded-md flex items-center justify-center gap-2 transition-colors"
            >
              <Film className="w-4 h-4" />
              <span>{language === 'km' ? 'ចាប់ផ្តើមនាំចេញវីដេអូ' : 'Render Master Video'}</span>
            </button>
          )}

          <div className="pt-3 border-t border-white/8 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleDownloadSrt}
              className="py-2 px-3 bg-[#181B22] hover:bg-zinc-800 border border-white/10 rounded text-xs text-zinc-200 flex items-center justify-center gap-1.5 transition-colors"
            >
              <Captions className="w-3.5 h-3.5 text-zinc-400" />
              <span>Export Subtitles (.srt)</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadProjectJson}
              className="py-2 px-3 bg-[#181B22] hover:bg-zinc-800 border border-white/10 rounded text-xs text-zinc-200 flex items-center justify-center gap-1.5 transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-zinc-400" />
              <span>Export Project (.json)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
