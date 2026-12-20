export interface SvgStickerDef {
  id: string;
  nameKm: string;
  nameEn: string;
  svg: string;
}

export const SVG_STICKER_PRESETS: SvgStickerDef[] = [
  {
    id: 'sale_tag',
    nameKm: 'បញ្ចុះតម្លៃ HOT',
    nameEn: 'Hot Sale Tag',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 86">
      <defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#EF4444"/><stop offset="100%" stop-color="#B91C1C"/></linearGradient></defs>
      <rect x="6" y="6" width="168" height="74" rx="16" fill="url(#g1)" stroke="#FDE047" stroke-width="4"/>
      <text x="90" y="54" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-weight="900" font-size="34" fill="#FFFFFF" letter-spacing="2">SALE!</text>
    </svg>`,
  },
  {
    id: 'fire_hot',
    nameKm: 'ភ្លើងក្ដៅគគុក',
    nameEn: 'Fire Flame',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 110">
      <defs><linearGradient id="fg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FDE047"/><stop offset="55%" stop-color="#F97316"/><stop offset="100%" stop-color="#DC2626"/></linearGradient></defs>
      <path d="M52 6 C55 26 78 36 78 64 C78 85 65 102 48 102 C30 102 18 87 18 67 C18 48 30 37 36 22 C40 31 45 34 47 34 C44 20 47 11 52 6 Z" fill="url(#fg)" stroke="#FFFBEB" stroke-width="2.5"/>
      <path d="M49 52 C52 62 62 67 62 79 C62 89 55 96 47 96 C39 96 33 89 33 79 C33 68 42 63 49 52 Z" fill="#FEF08A"/>
    </svg>`,
  },
  {
    id: 'arrow_red',
    nameKm: 'ព្រួញចង្អុល',
    nameEn: 'Pointer Arrow',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80">
      <path d="M10 30 L70 30 L70 12 L112 40 L70 68 L70 50 L10 50 Z" fill="#FACC15" stroke="#18181B" stroke-width="5" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'star_burst',
    nameKm: 'ផ្កាយ ៥ ចំណុច',
    nameEn: 'Gold Star',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <polygon points="50,6 63,34 94,38 71,59 77,90 50,75 23,90 29,59 6,38 37,34" fill="#FBBF24" stroke="#FFFBEB" stroke-width="3.5" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'heart_like',
    nameKm: 'បេះដូង Like',
    nameEn: 'Heart Like',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 94">
      <path d="M50 86 C50 86 8 59 8 30 C8 16 19 6 32 6 C41 6 47 11 50 17 C53 11 59 6 68 6 C81 6 92 16 92 30 C92 59 50 86 50 86 Z" fill="#F43F5E" stroke="#FFFFFF" stroke-width="4"/>
    </svg>`,
  },
  {
    id: 'crown_vip',
    nameKm: 'មកុដ VIP',
    nameEn: 'VIP Crown',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90">
      <path d="M12 72 L18 24 L42 46 L60 14 L78 46 L102 24 L108 72 Z" fill="#F59E0B" stroke="#FEF3C7" stroke-width="3.5" stroke-linejoin="round"/>
      <rect x="12" y="72" width="96" height="10" rx="4" fill="#D97706" stroke="#FEF3C7" stroke-width="2"/>
      <circle cx="60" cy="14" r="5" fill="#FEF08A"/>
      <circle cx="18" cy="24" r="4.5" fill="#FEF08A"/>
      <circle cx="102" cy="24" r="4.5" fill="#FEF08A"/>
    </svg>`,
  },
  {
    id: 'verified_check',
    nameKm: 'ធានាគុណភាព 100%',
    nameEn: 'Verified 100%',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="42" fill="#10B981" stroke="#ECFDF5" stroke-width="4"/>
      <polyline points="29,51 44,66 72,34" fill="none" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'lightning_flash',
    nameKm: 'ផ្លេកបន្ទោរ Flash',
    nameEn: 'Flash Bolt',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 110">
      <polygon points="52,6 14,58 43,58 34,104 76,48 47,48" fill="#FACC15" stroke="#18181B" stroke-width="4" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'khmer_lotus',
    nameKm: 'ផ្កាឈូកមាសខ្មែរ',
    nameEn: 'Khmer Gold Lotus',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90">
      <path d="M60 12 C72 30 74 52 60 72 C46 52 48 30 60 12 Z" fill="#FBBF24" stroke="#FEF3C7" stroke-width="2.5"/>
      <path d="M60 72 C42 62 30 44 34 24 C47 34 55 52 60 72 Z" fill="#F59E0B" stroke="#FEF3C7" stroke-width="2"/>
      <path d="M60 72 C78 62 90 44 86 24 C73 34 65 52 60 72 Z" fill="#F59E0B" stroke="#FEF3C7" stroke-width="2"/>
      <path d="M60 74 C36 74 16 62 12 42 C29 45 45 58 60 74 Z" fill="#D97706" stroke="#FEF3C7" stroke-width="2"/>
      <path d="M60 74 C84 74 104 62 108 42 C91 45 75 58 60 74 Z" fill="#D97706" stroke="#FEF3C7" stroke-width="2"/>
    </svg>`,
  },
  {
    id: 'rec_badge',
    nameKm: 'ស្លាក REC កំពុងថត',
    nameEn: 'REC Cinema Badge',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 54">
      <rect x="4" y="4" width="132" height="46" rx="10" fill="rgba(12,14,18,0.85)" stroke="#EF4444" stroke-width="3"/>
      <circle cx="30" cy="27" r="10" fill="#EF4444"/>
      <text x="84" y="36" text-anchor="middle" font-family="JetBrains Mono, monospace" font-weight="700" font-size="24" fill="#FFFFFF" letter-spacing="2">REC</text>
    </svg>`,
  },
];

const stickerImgCache = new Map<string, HTMLImageElement>();

export function getStickerDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function getCachedStickerImage(stickerId: string): HTMLImageElement | null {
  const existing = stickerImgCache.get(stickerId);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return existing;
  }
  const def = SVG_STICKER_PRESETS.find((s) => s.id === stickerId);
  if (!def) return null;
  if (!existing) {
    const img = new Image();
    img.src = getStickerDataUri(def.svg);
    stickerImgCache.set(stickerId, img);
  }
  return existing && existing.complete ? existing : null;
}

export async function preloadAllSvgStickers(): Promise<void> {
  await Promise.all(
    SVG_STICKER_PRESETS.map(
      (def) =>
        new Promise<void>((resolve) => {
          const existing = stickerImgCache.get(def.id);
          if (existing && existing.complete && existing.naturalWidth > 0) {
            resolve();
            return;
          }
          const img = existing ?? new Image();
          img.onload = () => resolve();
          img.onerror = () => resolve();
          if (!existing) {
            img.src = getStickerDataUri(def.svg);
            stickerImgCache.set(def.id, img);
          }
        })
    )
  );
}
