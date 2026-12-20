import React from 'react';
import { Heart, MessageCircle, Send, Bookmark, Music2, MoreVertical, ThumbsUp, ThumbsDown } from 'lucide-react';
import { ReelSafeZonePlatform } from '../types/cinema';

interface ReelSafeZoneOverlayProps {
  platform: ReelSafeZonePlatform;
}

/**
 * Clean translucent safe-zone overlay representing real mobile UI occlusion areas
 * for Instagram Reels, TikTok, and YouTube Shorts.
 */
export const ReelSafeZoneOverlay: React.FC<ReelSafeZoneOverlayProps> = ({ platform }) => {
  if (platform === 'off') return null;

  const isIg = platform === 'instagram';
  const isTt = platform === 'tiktok';
  const isYt = platform === 'youtube_shorts';

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 pointer-events-none select-none overflow-hidden"
    >
      {/* Top header UI occlusion zone (~10–12%) */}
      <div className="absolute top-0 inset-x-0 h-[11%] bg-gradient-to-b from-black/55 to-transparent border-b border-dashed border-amber-300/35 flex items-start justify-between px-3 pt-2.5 text-[10px] font-medium text-white/75">
        <span>{isIg ? 'Reels' : isTt ? 'Following · For You' : 'Shorts'}</span>
        <span className="font-mono-tc text-[9px] text-amber-200/80">
          {isIg ? 'IG Safe Zone' : isTt ? 'TikTok Safe Zone' : 'Shorts Safe Zone'}
        </span>
      </div>

      {/* Center safe action rectangle guide */}
      <div
        className="absolute border border-dashed border-emerald-400/35 rounded-sm"
        style={{
          top: '12%',
          left: '5%',
          right: '17%',
          bottom: isTt ? '23%' : '21%',
        }}
      />

      {/* Right-side social interaction column (~16% width) */}
      <div className="absolute right-1.5 bottom-[20%] w-[14%] flex flex-col items-center gap-3.5 text-white/65">
        {isYt ? (
          <>
            <div className="flex flex-col items-center gap-0.5">
              <ThumbsUp className="w-4 h-4" />
              <span className="text-[8px] font-mono-tc">12K</span>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <ThumbsDown className="w-4 h-4" />
              <span className="text-[8px] font-mono-tc">Dislike</span>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <MessageCircle className="w-4 h-4" />
              <span className="text-[8px] font-mono-tc">348</span>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <Send className="w-4 h-4" />
              <span className="text-[8px] font-mono-tc">Share</span>
            </div>
            <MoreVertical className="w-4 h-4" />
          </>
        ) : (
          <>
            <div className="flex flex-col items-center gap-0.5">
              <Heart className="w-4 h-4" />
              <span className="text-[8px] font-mono-tc">24K</span>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <MessageCircle className="w-4 h-4" />
              <span className="text-[8px] font-mono-tc">412</span>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <Send className="w-4 h-4" />
              <span className="text-[8px] font-mono-tc">Share</span>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <Bookmark className="w-4 h-4" />
              <span className="text-[8px] font-mono-tc">{isTt ? 'Save' : ''}</span>
            </div>
            <MoreVertical className="w-3.5 h-3.5" />
          </>
        )}
      </div>

      {/* Bottom caption / handle / audio bar occlusion zone (~20–22%) */}
      <div
        className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/75 via-black/40 to-transparent border-t border-dashed border-amber-300/35 px-3 pb-3 flex flex-col justify-end gap-1"
        style={{ height: isTt ? '22%' : '20%' }}
      >
        <div className="text-[10px] font-semibold text-white/80 truncate max-w-[78%]">
          @creator.studio
        </div>
        <div className="text-[9px] text-white/60 leading-tight line-clamp-2 max-w-[76%]">
          Caption & hashtag area — keep key text above dashed line
        </div>
        <div className="flex items-center gap-1.5 text-[9px] text-white/55 pt-0.5">
          <Music2 className="w-3 h-3 shrink-0" />
          <span className="truncate max-w-[65%]">Original Audio · Studio Mix</span>
        </div>
      </div>
    </div>
  );
};
