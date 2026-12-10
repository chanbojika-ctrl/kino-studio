import React, { useEffect, useRef } from 'react';
import { ColorGrade } from '../types/cinema';
import { playheadBus } from '../utils/playheadBus';

interface VideoScopeProps {
  grade: ColorGrade;
  selectedClipId: string;
}

export const VideoScope: React.FC<VideoScopeProps> = ({
  grade,
  selectedClipId,
}) => {
  const scopeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const histBuffersRef = useRef({
    r: new Uint32Array(64),
    g: new Uint32Array(64),
    b: new Uint32Array(64),
  });
  const lastSampleTsRef = useRef(0);

  useEffect(() => {
    const scope = scopeCanvasRef.current;
    if (!scope) return;
    const sCtx = scope.getContext('2d');
    if (!sCtx) return;

    if (!offscreenRef.current) {
      const off = document.createElement('canvas');
      off.width = 128;
      off.height = 72;
      offscreenRef.current = off;
    }

    const drawScope = () => {
      const monitor = document.getElementById('kinoflow-monitor-canvas') as HTMLCanvasElement | null;
      const off = offscreenRef.current;
      if (!monitor || !off) return;
      const oCtx = off.getContext('2d', { willReadFrequently: true });
      if (!oCtx) return;

      const w = scope.width;
      const h = scope.height;
      sCtx.fillStyle = '#080A0E';
      sCtx.fillRect(0, 0, w, h);

      // Subtle IRE grid lines
      sCtx.strokeStyle = 'rgba(255,255,255,0.06)';
      sCtx.lineWidth = 1;
      [0.25, 0.5, 0.75].forEach((r) => {
        sCtx.beginPath();
        sCtx.moveTo(0, h * r);
        sCtx.lineTo(w, h * r);
        sCtx.stroke();
      });

      try {
        oCtx.drawImage(monitor, 0, 0, off.width, off.height);
        const data = oCtx.getImageData(0, 0, off.width, off.height).data;

        const bins = 64;
        const { r: rHist, g: gHist, b: bHist } = histBuffersRef.current;
        rHist.fill(0);
        gHist.fill(0);
        bHist.fill(0);

        for (let i = 0; i < data.length; i += 4) {
          rHist[data[i] >> 2]++;
          gHist[data[i + 1] >> 2]++;
          bHist[data[i + 2] >> 2]++;
        }

        let maxCount = 1;
        for (let b = 1; b < bins - 1; b++) {
          maxCount = Math.max(maxCount, rHist[b], gHist[b], bHist[b]);
        }

        const drawChannel = (hist: Uint32Array, stroke: string, fill: string) => {
          sCtx.beginPath();
          sCtx.moveTo(0, h);
          for (let b = 0; b < bins; b++) {
            const x = (b / (bins - 1)) * w;
            const norm = Math.min(1, hist[b] / maxCount);
            const y = h - norm * (h - 6);
            sCtx.lineTo(x, y);
          }
          sCtx.lineTo(w, h);
          sCtx.closePath();
          sCtx.fillStyle = fill;
          sCtx.fill();
          sCtx.strokeStyle = stroke;
          sCtx.lineWidth = 1.2;
          sCtx.stroke();
        };

        sCtx.globalCompositeOperation = 'screen';
        drawChannel(rHist, 'rgba(239, 68, 68, 0.85)', 'rgba(239, 68, 68, 0.16)');
        drawChannel(gHist, 'rgba(34, 197, 94, 0.85)', 'rgba(34, 197, 94, 0.16)');
        drawChannel(bHist, 'rgba(59, 130, 246, 0.85)', 'rgba(59, 130, 246, 0.16)');
        sCtx.globalCompositeOperation = 'source-over';
      } catch {
        // Ignore tainted canvas if cross-origin
      }
    };

    const raf = requestAnimationFrame(drawScope);
    const unsubscribe = playheadBus.subscribe(() => {
      const now = performance.now();
      if (now - lastSampleTsRef.current > 220) {
        lastSampleTsRef.current = now;
        requestAnimationFrame(drawScope);
      }
    });

    return () => {
      cancelAnimationFrame(raf);
      unsubscribe();
    };
  }, [grade, selectedClipId]);

  return (
    <div className="rounded-md border border-white/8 bg-[#080A0E] overflow-hidden">
      <div className="px-2.5 py-1 border-b border-white/6 flex items-center justify-between text-[10px] font-mono-tc text-zinc-400">
        <span>RGB HISTOGRAM</span>
        <span>0 — 255 IRE</span>
      </div>
      <canvas ref={scopeCanvasRef} width={256} height={72} className="w-full h-[72px] block" />
    </div>
  );
};
