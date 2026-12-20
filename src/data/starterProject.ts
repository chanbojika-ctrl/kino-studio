import { ColorGrade, FilmProject, LutPresetId } from '../types/cinema';

export type LutCategory = 'all' | 'cinema' | 'film' | 'portrait' | 'mono' | 'mood';

export interface LutPresetMeta {
  name: string;
  nameKm: string;
  category: Exclude<LutCategory, 'all'>;
  swatch: string;
  grade: Omit<ColorGrade, 'lut'>;
}

export const LUT_CATEGORIES: Array<{ id: LutCategory; labelEn: string; labelKm: string }> = [
  { id: 'all', labelEn: 'All', labelKm: 'ទាំងអស់' },
  { id: 'cinema', labelEn: 'Cinema', labelKm: 'ភាពយន្ត' },
  { id: 'film', labelEn: 'Film', labelKm: 'ហ្វីល' },
  { id: 'portrait', labelEn: 'Portrait', labelKm: 'ស្បែក/មនុស្ស' },
  { id: 'mono', labelEn: 'B&W', labelKm: 'ស-ខ្មៅ' },
  { id: 'mood', labelEn: 'Mood', labelKm: 'បរិយាកាស' },
];

export const LUT_PRESETS: Record<LutPresetId, LutPresetMeta> = {
  rec709: {
    name: 'Rec.709 Natural',
    nameKm: 'ធម្មជាតិ Rec.709',
    category: 'cinema',
    swatch: 'linear-gradient(135deg, #2b3440 0%, #64748b 50%, #cbd5e1 100%)',
    grade: { exposure: 0, contrast: 100, saturation: 100, temperature: 0, tint: 0, shadows: 0, vignette: 12, grain: 8, halation: 0, blur: 0 },
  },
  angkor_amber: {
    name: 'Angkor Amber',
    nameKm: 'ពន្លឺមាសអង្គរ',
    category: 'cinema',
    swatch: 'linear-gradient(135deg, #2c1810 0%, #b45309 55%, #fcd34d 100%)',
    grade: { exposure: 4, contrast: 112, saturation: 108, temperature: 16, tint: 4, shadows: -6, vignette: 28, grain: 14, halation: 14, blur: 0 },
  },
  teal_orange: {
    name: 'Teal & Gold',
    nameKm: 'ខៀវជ្រៅ និងមាស',
    category: 'cinema',
    swatch: 'linear-gradient(135deg, #0f3d4c 0%, #1e6070 48%, #d97706 100%)',
    grade: { exposure: 2, contrast: 116, saturation: 112, temperature: 8, tint: -6, shadows: -10, vignette: 24, grain: 12, halation: 8, blur: 0 },
  },
  dune_spice: {
    name: 'Dune Desert',
    nameKm: 'វាលខ្សាច់ Dune',
    category: 'cinema',
    swatch: 'linear-gradient(135deg, #3c2214 0%, #a8642d 52%, #e6bc82 100%)',
    grade: { exposure: 2, contrast: 114, saturation: 82, temperature: 22, tint: 6, shadows: -12, vignette: 30, grain: 18, halation: 12, blur: 0 },
  },
  kodak_2383: {
    name: 'Kodak 2383 Print',
    nameKm: 'ហ្វីល Kodak 2383',
    category: 'film',
    swatch: 'linear-gradient(135deg, #1b2838 0%, #785a3a 55%, #f0c27b 100%)',
    grade: { exposure: 0, contrast: 118, saturation: 96, temperature: 10, tint: -2, shadows: -8, vignette: 22, grain: 20, halation: 12, blur: 0 },
  },
  fujifilm_eterna: {
    name: 'Fuji Eterna Soft',
    nameKm: 'ហ្វីល Fuji Eterna',
    category: 'film',
    swatch: 'linear-gradient(135deg, #1f3338 0%, #4d7c74 55%, #c7d6c3 100%)',
    grade: { exposure: 3, contrast: 94, saturation: 88, temperature: -4, tint: -8, shadows: 14, vignette: 16, grain: 16, halation: 6, blur: 0 },
  },
  cinestill_800t: {
    name: 'CineStill 800T',
    nameKm: 'ហ្វីល CineStill 800T',
    category: 'film',
    swatch: 'linear-gradient(135deg, #0b1c2c 0%, #2b5c6e 48%, #d95c48 100%)',
    grade: { exposure: -2, contrast: 118, saturation: 106, temperature: -16, tint: -8, shadows: 6, vignette: 28, grain: 22, halation: 32, blur: 0 },
  },
  velvia_vivid: {
    name: 'Velvia Vivid',
    nameKm: 'ពណ៌រស់ Velvia',
    category: 'film',
    swatch: 'linear-gradient(135deg, #143642 0%, #0f8b8d 45%, #ec9a29 100%)',
    grade: { exposure: 2, contrast: 124, saturation: 136, temperature: 4, tint: 4, shadows: -14, vignette: 18, grain: 10, halation: 6, blur: 0 },
  },
  vintage_fade: {
    name: 'Faded 70s',
    nameKm: 'ហ្វីលចាស់ 70s',
    category: 'film',
    swatch: 'linear-gradient(135deg, #40322c 0%, #9b7f62 55%, #d9cba8 100%)',
    grade: { exposure: 5, contrast: 86, saturation: 76, temperature: 18, tint: 5, shadows: 24, vignette: 32, grain: 28, halation: 16, blur: 0.5 },
  },
  portra_warm: {
    name: 'Portra Golden',
    nameKm: 'ពន្លឺស្បែក Portra',
    category: 'portrait',
    swatch: 'linear-gradient(135deg, #5c4033 0%, #c88d6b 55%, #fde2c4 100%)',
    grade: { exposure: 6, contrast: 96, saturation: 104, temperature: 12, tint: 6, shadows: 12, vignette: 14, grain: 15, halation: 10, blur: 0 },
  },
  clean_studio: {
    name: 'Studio Clean',
    nameKm: 'ពណ៌ស្អាត Studio',
    category: 'portrait',
    swatch: 'linear-gradient(135deg, #334155 0%, #94a3b8 55%, #f8fafc 100%)',
    grade: { exposure: 8, contrast: 102, saturation: 98, temperature: 2, tint: 2, shadows: 16, vignette: 6, grain: 0, halation: 0, blur: 0 },
  },
  noir_mono: {
    name: 'Noir Monochrome',
    nameKm: 'ស-ខ្មៅ Noir',
    category: 'mono',
    swatch: 'linear-gradient(135deg, #09090b 0%, #3f3f46 52%, #e4e4e7 100%)',
    grade: { exposure: -2, contrast: 128, saturation: 0, temperature: -4, tint: 0, shadows: -18, vignette: 42, grain: 26, halation: 0, blur: 0 },
  },
  silver_classic: {
    name: 'Silver Classic',
    nameKm: 'ស-ខ្មៅក្លាស៊ិក',
    category: 'mono',
    swatch: 'linear-gradient(135deg, #18181b 0%, #71717a 52%, #f4f4f5 100%)',
    grade: { exposure: 3, contrast: 108, saturation: 0, temperature: 0, tint: 0, shadows: 10, vignette: 20, grain: 18, halation: 0, blur: 0 },
  },
  bleach_bypass: {
    name: 'Bleach Bypass',
    nameKm: 'កម្រិតផ្ទុយខ្ពស់',
    category: 'mood',
    swatch: 'linear-gradient(135deg, #111827 0%, #4b5563 52%, #9ca3af 100%)',
    grade: { exposure: -4, contrast: 136, saturation: 62, temperature: -8, tint: -4, shadows: -16, vignette: 34, grain: 24, halation: 0, blur: 0 },
  },
  neon_night: {
    name: 'Cyber Night',
    nameKm: 'រាត្រី Neon',
    category: 'mood',
    swatch: 'linear-gradient(135deg, #0c1445 0%, #2563eb 48%, #c026d3 100%)',
    grade: { exposure: -4, contrast: 124, saturation: 132, temperature: -20, tint: 18, shadows: -10, vignette: 36, grain: 16, halation: 22, blur: 0 },
  },
  nordic_slate: {
    name: 'Nordic Slate',
    nameKm: 'ខៀវទឹកកក Nordic',
    category: 'mood',
    swatch: 'linear-gradient(135deg, #1e293b 0%, #475569 52%, #cbd5e1 100%)',
    grade: { exposure: 0, contrast: 106, saturation: 74, temperature: -18, tint: -4, shadows: 14, vignette: 22, grain: 12, halation: 0, blur: 0 },
  },
  emerald_forest: {
    name: 'Emerald Noir',
    nameKm: 'បៃតងជ្រៅ Emerald',
    category: 'mood',
    swatch: 'linear-gradient(135deg, #06281e 0%, #0f6b4b 52%, #8ec7a8 100%)',
    grade: { exposure: -2, contrast: 118, saturation: 90, temperature: -6, tint: -18, shadows: -16, vignette: 32, grain: 16, halation: 6, blur: 0 },
  },
  dream_glow: {
    name: 'Warm Dream',
    nameKm: 'ពន្លឺស្រទន់ Dream',
    category: 'mood',
    swatch: 'linear-gradient(135deg, #4a2545 0%, #b4656f 52%, #fbd1a2 100%)',
    grade: { exposure: 8, contrast: 92, saturation: 110, temperature: 14, tint: 10, shadows: 18, vignette: 18, grain: 10, halation: 34, blur: 1.5 },
  },
};

/**
 * Smoothly blends a LUT preset with neutral Rec.709 according to intensity (0..100%).
 */
export function blendLutGrade(lutId: LutPresetId, intensityPct: number): ColorGrade {
  const clamped = Math.max(0, Math.min(100, Math.round(intensityPct)));
  const t = clamped / 100;
  const target = LUT_PRESETS[lutId].grade;
  const lerp = (neutral: number, val: number) => neutral + (val - neutral) * t;

  return {
    lut: lutId,
    exposure: Math.round(lerp(0, target.exposure)),
    contrast: Math.round(lerp(100, target.contrast)),
    saturation: Math.round(lerp(100, target.saturation)),
    temperature: Math.round(lerp(0, target.temperature)),
    tint: Math.round(lerp(0, target.tint ?? 0)),
    shadows: Math.round(lerp(0, target.shadows ?? 0)),
    vignette: Math.round(lerp(0, target.vignette)),
    grain: Math.round(lerp(0, target.grain)),
    halation: Math.round(lerp(0, target.halation ?? 0)),
    blur: Math.round(lerp(0, target.blur ?? 0) * 10) / 10,
    filterIntensity: clamped,
  };
}

export const DEFAULT_PROJECT: FilmProject = {
  id: 'kinoflow-project-01',
  title: 'គម្រោងថ្មី · Untitled Film',
  director: 'Director Cut',
  fps: 24,
  aspectRatio: '16:9',
  clips: [],
  audioClips: [],
  subtitles: [],
  markers: [],
};
