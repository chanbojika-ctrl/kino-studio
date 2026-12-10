export type BaseGeminiVoice = 'Charon' | 'Kore' | 'Fenrir' | 'Puck' | 'Zephyr';

export type KhmerVoiceCategory =
  | 'drama'
  | 'comedy'
  | 'commercial'
  | 'storyteller'
  | 'news'
  | 'action'
  | 'cloned';

export interface KhmerVoicePreset {
  id: string;
  nameKm: string;
  nameEn: string;
  category: KhmerVoiceCategory;
  baseVoice: BaseGeminiVoice;
  stylePrompt: string;
  pitchSemitones: number; // -4 to +4 subtle acoustic shaping
  speakingRate: number; // 0.85 to 1.2
  summaryKm: string;
  summaryEn: string;
  isCloned?: boolean;
  createdAt?: string;
}

export const KHMER_STAR_VOICES: KhmerVoicePreset[] = [
  {
    id: 'kh_male_drama_lead',
    nameKm: 'តួឯកប្រុសរឿងភាគមនោសញ្ចេតនា',
    nameEn: 'Khmer Male Romantic Lead',
    category: 'drama',
    baseVoice: 'Charon',
    stylePrompt:
      'Warm, heartfelt Cambodian cinema romantic male lead actor, smooth baritone tone, sincere emotional pauses, natural Phnom Penh conversational inflection',
    pitchSemitones: -0.5,
    speakingRate: 0.96,
    summaryKm: 'សំឡេងធ្ងន់កក់ក្ដៅ មនោសញ្ចេតនាជ្រាលជ្រៅ បែបតួឯកប្រុសខ្មែរ',
    summaryEn: 'Warm sincere baritone hero delivery for Cambodian drama',
  },
  {
    id: 'kh_female_teardrop_lead',
    nameKm: 'តួឯកស្រីទឹកភ្នែក / រំជួលចិត្ត',
    nameEn: 'Khmer Female Dramatic Lead',
    category: 'drama',
    baseVoice: 'Kore',
    stylePrompt:
      'Tender, expressive Cambodian female drama star, delicate emotional breath, gentle trembling warmth, intimate film close-up vocal presence',
    pitchSemitones: 0.5,
    speakingRate: 0.95,
    summaryKm: 'សំឡេងស្រទន់រំជួលចិត្ត មានមនោសញ្ចេតនា បែបតួឯកស្រីរឿងភាគ',
    summaryEn: 'Expressive heartfelt heroine tone for dramatic Khmer cinema',
  },
  {
    id: 'kh_comedy_star',
    nameKm: 'តារាកំប្លែងស្រុកខ្មែរ',
    nameEn: 'Cambodian Comedy Star',
    category: 'comedy',
    baseVoice: 'Puck',
    stylePrompt:
      'Playful, animated Cambodian comedy actor, lively melodic inflection, witty upbeat timing, bright cheerful rural-modern comic charm',
    pitchSemitones: 1.5,
    speakingRate: 1.08,
    summaryKm: 'សំឡេងរស់រវើក កំប្លែងស្ងួត និងកំប្លែងសើចសប្បាយ បែបតារាកំប្លែងខ្មែរ',
    summaryEn: 'Animated witty comic timing inspired by Cambodian comedy performers',
  },
  {
    id: 'kh_pro_commercial',
    nameKm: 'ពិធីករស្ពតពាណិជ្ជកម្មល្បី',
    nameEn: 'Cambodian Ad & Brand Host',
    category: 'commercial',
    baseVoice: 'Fenrir',
    stylePrompt:
      'Crisp, high-trust Cambodian commercial TV and social media ad narrator, energetic persuasive cadence, clear call-to-action punch',
    pitchSemitones: 0,
    speakingRate: 1.06,
    summaryKm: 'សំឡេងច្បាស់មាំទាំ ទាក់ទាញទំនុកចិត្ត សម្រាប់ស្ពតលក់ផលិតផល និងហាង',
    summaryEn: 'Confident high-converting ad narrator for Cambodian brand spots',
  },
  {
    id: 'kh_female_host',
    nameKm: 'ពិធីការិនីសុភាពរមទម',
    nameEn: 'Elegant Khmer Female Emcee',
    category: 'commercial',
    baseVoice: 'Zephyr',
    stylePrompt:
      'Poised, gracious, smiling Cambodian lifestyle and beauty presenter, warm polite cadence, welcoming studio microphone clarity',
    pitchSemitones: 0.8,
    speakingRate: 1.0,
    summaryKm: 'សំឡេងស្រទន់សុភាពរមទម បែបពិធីការិនីទូរទស្សន៍ និងផលិតផលប្រណីត',
    summaryEn: 'Polished, welcoming Cambodian female presenter for luxury & lifestyle',
  },
  {
    id: 'kh_ancient_narrator',
    nameKm: 'អ្នកនិទានរឿងបុរាណ / អាថ៌កំបាំង',
    nameEn: 'Ancient Khmer Folktale Sage',
    category: 'storyteller',
    baseVoice: 'Charon',
    stylePrompt:
      'Deep, resonant ancient Cambodian legend storyteller, grave atmospheric slow pacing, wise elders cadence, echoing cinema documentary depth',
    pitchSemitones: -2.0,
    speakingRate: 0.9,
    summaryKm: 'សំឡេងធ្ងន់អាថ៌កំបាំង សម្រាប់រឿងព្រេងបុរាណ និងភាពយន្តប្រវត្តិសាស្ត្រ',
    summaryEn: 'Deep atmospheric sage narrator for Khmer legends and historical tales',
  },
  {
    id: 'kh_tiktok_creator',
    nameKm: 'យុវវ័យ TikTok / Reels រស់រវើក',
    nameEn: 'Phnom Penh Viral Creator',
    category: 'commercial',
    baseVoice: 'Puck',
    stylePrompt:
      'Punchy, fast-paced young Phnom Penh TikTok & Reels creator, natural street-smart excitement, tight scroll-stopping opening hook',
    pitchSemitones: 1.0,
    speakingRate: 1.12,
    summaryKm: 'សំឡេងលឿនទាក់ភ្នែក សម្រាប់វីដេអូខ្លី TikTok, Reels និង Shorts',
    summaryEn: 'Energetic scroll-stopping creator delivery for vertical Reels & TikTok',
  },
  {
    id: 'kh_action_noir',
    nameKm: 'តួអង្គ Action / ស៊ើបអង្កេត',
    nameEn: 'Khmer Action & Noir Lead',
    category: 'action',
    baseVoice: 'Fenrir',
    stylePrompt:
      'Gritty, low-register Cambodian action & crime thriller hero, restrained gravelly intensity, sharp dramatic pauses',
    pitchSemitones: -2.4,
    speakingRate: 0.95,
    summaryKm: 'សំឡេងមុតស្រួច ធ្ងន់ម៉ឺងម៉ាត់ សម្រាប់ឈុតវាយតប់ និងស៊ើបអង្កេត',
    summaryEn: 'Gritty, intense low-register thriller voice for action & noir scenes',
  },
  {
    id: 'kh_news_doc',
    nameKm: 'អ្នកអានព័ត៌មាន / ឯកសារផ្លូវការ',
    nameEn: 'Cambodian Broadcast Anchor',
    category: 'news',
    baseVoice: 'Charon',
    stylePrompt:
      'Authoritative, balanced Cambodian national broadcast anchor & documentary voice, formal crisp enunciation, steady studio precision',
    pitchSemitones: 0,
    speakingRate: 1.0,
    summaryKm: 'សំឡេងស្ដង់ដារផ្លូវការ ច្បាស់ល្អ សម្រាប់ឯកសារ និងព័ត៌មាន',
    summaryEn: 'Clear authoritative broadcast journalism and documentary narration',
  },
  {
    id: 'kh_poetic_voice',
    nameKm: 'តារានិទានបែបកំណាព្យ / ទឹកដម',
    nameEn: 'Khmer Poetic Storyteller',
    category: 'storyteller',
    baseVoice: 'Zephyr',
    stylePrompt:
      'Lyrical, silky Cambodian poetic narrator, soft rhythmic flow like classic Khmer literature recitation, warm nostalgic feeling',
    pitchSemitones: -0.3,
    speakingRate: 0.92,
    summaryKm: 'សំឡេងមានទឹកដមរណ្ដំ ទន់ភ្លន់ សម្រាប់អត្ថបទកំណាព្យ និងរឿងមនោសញ្ចេតនា',
    summaryEn: 'Melodic, lyrical storytelling voice with classic Cambodian warmth',
  },
];

const CLONED_VOICES_STORAGE_KEY = 'kinoflow_cloned_voices_v1';

export function loadClonedVoices(): KhmerVoicePreset[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CLONED_VOICES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is KhmerVoicePreset => Boolean(v && v.id && v.baseVoice));
  } catch {
    return [];
  }
}

export function saveClonedVoice(voice: KhmerVoicePreset): KhmerVoicePreset[] {
  const existing = loadClonedVoices().filter((v) => v.id !== voice.id);
  const next = [{ ...voice, isCloned: true, category: 'cloned' as const }, ...existing].slice(0, 24);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CLONED_VOICES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota issues
    }
  }
  return next;
}

export function deleteClonedVoice(voiceId: string): KhmerVoicePreset[] {
  const next = loadClonedVoices().filter((v) => v.id !== voiceId);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CLONED_VOICES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota issues
    }
  }
  return next;
}

export function getAllKhmerVoices(clonedList?: KhmerVoicePreset[]): KhmerVoicePreset[] {
  const clones = clonedList ?? loadClonedVoices();
  return [...clones, ...KHMER_STAR_VOICES];
}

export function findKhmerVoiceById(
  voiceId: string,
  clonedList?: KhmerVoicePreset[]
): KhmerVoicePreset | undefined {
  return getAllKhmerVoices(clonedList).find((v) => v.id === voiceId);
}
