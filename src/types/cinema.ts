export type Language = 'km' | 'en';

export type WorkspaceTab =
  | 'timeline'
  | 'reels'
  | 'screenplay'
  | 'storyboard'
  | 'marketing'
  | 'agent'
  | 'models';

export type ReelSafeZonePlatform = 'off' | 'instagram' | 'tiktok' | 'youtube_shorts';

export type AspectRatioMode = '2.39:1' | '21:9' | '16:9' | '4:3' | '1:1' | '4:5' | '9:16';

export type CameraMotion =
  | 'dolly_in'
  | 'dolly_out'
  | 'pan_left'
  | 'pan_right'
  | 'handheld'
  | 'static';

export type TransitionType = 'cut' | 'crossfade' | 'dip_black' | 'wipe_left' | 'slide_left';

export type FitMode = 'cover' | 'contain_blur' | 'contain_black';

export type LutPresetId =
  | 'rec709'
  | 'angkor_amber'
  | 'noir_mono'
  | 'teal_orange'
  | 'kodak_2383'
  | 'bleach_bypass'
  | 'fujifilm_eterna'
  | 'portra_warm'
  | 'silver_classic'
  | 'neon_night'
  | 'vintage_fade'
  | 'dream_glow'
  | 'dune_spice'
  | 'nordic_slate'
  | 'cinestill_800t'
  | 'velvia_vivid'
  | 'emerald_forest'
  | 'clean_studio';

export type AmbientScoreMood = 'none' | 'ancient_drone' | 'noir_rain' | 'tension_pulse' | 'horizon_strings';

export interface ColorGrade {
  lut: LutPresetId;
  exposure: number; // -40 to +40
  contrast: number; // 70 to 150
  saturation: number; // 0 to 160
  temperature: number; // -30 (cool) to +30 (warm)
  tint?: number; // -30 (green) to +30 (magenta)
  shadows?: number; // -40 (deep/crushed) to +40 (lifted matte)
  vignette: number; // 0 to 100
  grain: number; // 0 to 60
  halation?: number; // 0 to 60 warm film highlight bloom
  blur?: number; // 0 to 12 px gaussian softness
  filterIntensity?: number; // 0 to 100 blend strength of active LUT preset
}

export type FilmGrainStock = 'off' | '16mm' | '35mm';

export interface FilmGrainConfig {
  stock: FilmGrainStock;
  intensity: number; // 0 to 100
  size?: number; // 0.6 to 1.8 multiplier (default 1.0)
  animate?: boolean; // temporal frame-by-frame flicker (default true)
  colorNoise?: boolean; // subtle organic chroma halide vs pure monochrome silver
  dustAndHair?: boolean; // subtle celluloid dust specks & gate hair
}

export type KeyframeEasing = 'linear' | 'ease_in' | 'ease_out' | 'ease_in_out' | 'hold';

export interface ClipKeyframe {
  id: string;
  timeSec: number; // Local clip time (0 .. clip.durationSec)
  opacity?: number; // 0 to 1
  scale?: number; // 0.3 to 3.0
  easing?: KeyframeEasing;
}

export interface ClipCrop {
  top: number; // 0 to 45 (%)
  right: number; // 0 to 45 (%)
  bottom: number; // 0 to 45 (%)
  left: number; // 0 to 45 (%)
}

export type MaskShape =
  | 'none'
  | 'circle'
  | 'rounded'
  | 'split_lr'
  | 'film_strip'
  | 'heart'
  | 'star';

export interface ClipMask {
  shape: MaskShape;
  scale: number; // 20 to 150 (%)
  xPct: number; // -40 to +40 (%)
  yPct: number; // -40 to +40 (%)
  invert?: boolean;
}

export interface ClipRetouch {
  smooth: number; // 0 to 100
  brighten: number; // 0 to 100
  clarity: number; // 0 to 100
  warmth: number; // -30 to +30
}

export type CutoutMode =
  | 'none'
  | 'green_screen'
  | 'blue_screen'
  | 'dark_key'
  | 'light_key';

export interface ClipCutout {
  mode: CutoutMode;
  tolerance: number; // 10 to 120
}

export type OverlayBlendMode = 'source-over' | 'screen' | 'multiply' | 'overlay';

export interface ClipOverlay {
  url: string;
  name?: string;
  xPct: number; // 5 to 95 (%)
  yPct: number; // 5 to 95 (%)
  scalePct: number; // 10 to 100 (% of canvas width)
  opacity: number; // 0 to 1
  blendMode: OverlayBlendMode;
}

export interface ClipStickerItem {
  id: string;
  stickerId: string;
  xPct: number; // 5 to 95 (%)
  yPct: number; // 5 to 95 (%)
  scalePct: number; // 6 to 60 (% of min canvas dim)
  rotationDeg: number; // -180 to 180
  opacity: number; // 0.1 to 1
  pulse?: boolean;
}

export interface AudioVolumeClipboard {
  volume: number;
  fadeInSec?: number;
  fadeOutSec?: number;
  muted?: boolean;
}

export interface ShotClip {
  id: string;
  title: string;
  slugline: string;
  mediaType: 'image' | 'video';
  mediaUrl: string;
  durationSec: number;
  sourceDurationSec?: number;
  trimStartSec: number;
  playbackRate?: number; // 0.25 to 4.0
  videoVolume?: number; // 0 to 1 for native video audio
  videoMuted?: boolean;
  fitMode?: FitMode;
  opacity?: number; // 0 to 1 static base opacity (default 1)
  zoomScale?: number; // 0.3 to 2.8
  panX?: number; // -50 to +50 (% of frame)
  panY?: number; // -50 to +50 (% of frame)
  rotationDeg?: number; // -180 to 180
  flipH?: boolean;
  flipV?: boolean;
  crop?: ClipCrop;
  mask?: ClipMask;
  retouch?: ClipRetouch;
  cutout?: ClipCutout;
  overlay?: ClipOverlay;
  stickers?: ClipStickerItem[];
  fadeInSec?: number; // 0 to 2.0
  fadeOutSec?: number; // 0 to 2.0
  keyframes?: ClipKeyframe[];
  shotSize: string;
  lens: string;
  cameraMove: CameraMotion;
  motionIntensity: number; // 0 to 100
  transitionIn: TransitionType;
  transitionDurationSec: number;
  lighting: string;
  dialogue: string;
  titleOverlay: string;
  titlePosition: 'center' | 'lower_third' | 'none';
  titleStyle?: 'display' | 'mono' | 'editorial';
  titleColor?: string;
  visualPrompt: string;
  grade: ColorGrade;
}

export interface AudioTrackClip {
  id: string;
  track: 'A1' | 'A2';
  title: string;
  sourceType: 'tts' | 'upload' | 'synth' | 'mic';
  audioUrl?: string;
  synthMood?: AmbientScoreMood;
  startTimeSec: number;
  durationSec: number;
  volume: number; // 0 to 1
  fadeInSec?: number; // 0 to 2.0
  fadeOutSec?: number; // 0 to 2.0
}

export interface SubtitleCue {
  id: string;
  startTimeSec: number;
  endTimeSec: number;
  text: string;
}

export interface TimelineMarker {
  id: string;
  timeSec: number;
  label: string;
}

export type CaptionStyle =
  | 'cinema_box'
  | 'kinetic_word'
  | 'outline_clean'
  | 'tiktok_pop'
  | 'neon_glow'
  | 'pill_highlight'
  | 'typewriter_fade'
  | 'khmer_gold_serif'
  | 'karaoke_fill'
  | 'broadcast_lower';

export interface CaptionStyleConfig {
  sizeScale?: number; // 0.7 to 1.5
  yOffsetPct?: number; // 3 to 50 (% from bottom inside frame)
  accentColor?: string; // Hex accent color
}

export interface BrandOverlayConfig {
  enabled: boolean;
  logoUrl: string;
  bgMode: 'flood_auto' | 'dark_key' | 'light_key' | 'none';
  threshold: number;
  enable3D: boolean;
  depth3D: number;
  position: 'top_right' | 'top_left' | 'bottom_right' | 'bottom_left';
  sizePct: number;
  opacity: number;
}

export type MasterDeliveryProfile = 'cinema_master' | 'social_reels' | 'broadcast_hd' | 'trailer_cut';

export interface ProjectSnapshot {
  id: string;
  label: string;
  createdAt: string;
  clipsCount: number;
  durationSec: number;
  projectData: string;
}

export interface FilmProject {
  id: string;
  title: string;
  director: string;
  fps: 24 | 30;
  aspectRatio: AspectRatioMode;
  masterProfile?: MasterDeliveryProfile;
  updatedAt?: string;
  notes?: string;
  snapshots?: ProjectSnapshot[];
  captionStyle?: CaptionStyle;
  captionConfig?: CaptionStyleConfig;
  characterBible?: string;
  brandOverlay?: BrandOverlayConfig;
  filmGrain?: FilmGrainConfig;
  clips: ShotClip[];
  audioClips: AudioTrackClip[];
  subtitles: SubtitleCue[];
  markers?: TimelineMarker[];
}

export type AiEngineMode = 'auto' | 'meta_llama' | 'gemini';

export interface DirectorMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  modelUsed?: string;
}

export interface FlowCreditState {
  dailyCreditsRemaining: number;
  dailyCreditsMax: number;
  agentMessagesToday: number;
  agentDailyLimit: number;
  selectedImageModel: 'nano_banana_2' | 'nano_banana_3';
  selectedVideoModel: 'veo_omni_fast' | 'veo_omni_pro';
  selectedEditPlan: 'capcut_free' | 'capcut_pro';
  preferredAiEngine?: AiEngineMode;
  lastResetDate: string;
}

export type RingCategoryId = 'edit' | 'fx' | 'audio_studio' | 'master';

export type RingToolId =
  | 'auto_edition'
  | 'split'
  | 'speed'
  | 'transform'
  | 'crop'
  | 'mirror'
  | 'replace'
  | 'delete'
  | 'retouch'
  | 'cutout'
  | 'mask'
  | 'overlay'
  | 'sticker'
  | 'opacity'
  | 'color'
  | 'caption'
  | 'sfx'
  | 'voice_enhance'
  | 'paste_volume'
  | 'khmer_voice'
  | 'screenplay'
  | 'storyboard'
  | 'marketing'
  | 'director_ai'
  | 'project_hub'
  | 'new_master'
  | 'duplicate_project'
  | 'save_snapshot'
  | 'export_master'
  | 'export_json'
  | 'toggle_guides'
  | 'models_credits';
