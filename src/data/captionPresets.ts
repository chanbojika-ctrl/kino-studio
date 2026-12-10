import { CaptionStyle } from '../types/cinema';

export interface CaptionEffectPreset {
  id: CaptionStyle;
  nameKm: string;
  nameEn: string;
  tagKm: string;
  tagEn: string;
}

export const CAPTION_EFFECT_PRESETS: CaptionEffectPreset[] = [
  {
    id: 'cinema_box',
    nameKm: 'ប្រអប់ភាពយន្ត',
    nameEn: 'Cinema Box',
    tagKm: 'បុរាណច្បាស់',
    tagEn: 'Classic Slate',
  },
  {
    id: 'kinetic_word',
    nameKm: 'រំលេចតាមពាក្យ',
    nameEn: 'Active Word',
    tagKm: 'រត់តាមសំឡេង',
    tagEn: 'Word Sync',
  },
  {
    id: 'tiktok_pop',
    nameKm: 'ស្ទីល TikTok លោត',
    nameEn: 'TikTok Bounce',
    tagKm: 'ពាក្យលោតធំ',
    tagEn: 'Viral Pop',
  },
  {
    id: 'pill_highlight',
    nameKm: 'ប្រអប់ពាក្យរត់',
    nameEn: 'Sliding Pill',
    tagKm: 'ផ្ទៃរំលេចពាក្យ',
    tagEn: 'Pill Sync',
  },
  {
    id: 'neon_glow',
    nameKm: 'ភ្លើងណេអុងរស្មី',
    nameEn: 'Neon Glow',
    tagKm: 'ពន្លឺចែងចាំង',
    tagEn: 'Luminous',
  },
  {
    id: 'khmer_gold_serif',
    nameKm: 'មាសរាជវង្សខ្មែរ',
    nameEn: 'Khmer Royal Gold',
    tagKm: 'ពុម្ពអក្សរមាស',
    tagEn: 'Gold Serif',
  },
  {
    id: 'karaoke_fill',
    nameKm: 'ខារ៉ាអូខេហូរពណ៌',
    nameEn: 'Karaoke Sweep',
    tagKm: 'ប្ដូរពណ៌រលូន',
    tagEn: 'Gradient Flow',
  },
  {
    id: 'typewriter_fade',
    nameKm: 'អក្សរវាយបញ្ចូល',
    nameEn: 'Typewriter Reveal',
    tagKm: 'លេចម្ដងមួយពាក្យ',
    tagEn: 'Reveal + Bar',
  },
  {
    id: 'outline_clean',
    nameKm: 'គែមអក្សរស្អាត',
    nameEn: 'Clean Outline',
    tagKm: 'គ្មានផ្ទៃក្រោយ',
    tagEn: 'Bordered',
  },
  {
    id: 'broadcast_lower',
    nameKm: 'បន្ទះព័ត៌មាន',
    nameEn: 'Broadcast Bar',
    tagKm: 'របារឯកសារ',
    tagEn: 'Editorial',
  },
];

export const CAPTION_ACCENT_SWATCHES = [
  '#FCD34D', // Amber Gold
  '#38BDF8', // Sky Cyan
  '#FB7185', // Rose Pink
  '#34D399', // Emerald Mint
  '#C084FC', // Electric Violet
  '#FFFFFF', // Pure White
];
