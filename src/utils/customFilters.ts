import { ColorGrade, LutPresetId } from '../types/cinema';

export interface CustomFilterPreset {
  id: string;
  name: string;
  grade: ColorGrade;
  createdAt: string;
}

const FAVORITES_KEY = 'kinoflow_favorite_filters_v1';
const CUSTOM_FILTERS_KEY = 'kinoflow_custom_filters_v1';

export function loadFavoriteFilters(): LutPresetId[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LutPresetId[]) : [];
  } catch {
    return [];
  }
}

export function saveFavoriteFilters(ids: LutPresetId[]): void {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCustomFilters(): CustomFilterPreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_FILTERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CustomFilterPreset[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomFilters(items: CustomFilterPreset[]): void {
  try {
    localStorage.setItem(CUSTOM_FILTERS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}
