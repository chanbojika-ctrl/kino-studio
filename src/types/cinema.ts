export type Language = 'km' | 'en';

export type WorkspaceTab = 'timeline' | 'screenplay' | 'storyboard' | 'marketing' | 'agent' | 'models';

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
  | 'bleach_bypass';

export type AmbientScoreMood = 'none' | 'ancient_drone' | 'noir_rain' | 'tension_pulse' | 'horizon_strings';

export interface ColorGrade {
  lut: LutPresetId;
  exposure: number; // -40 to +40
  contrast: number; // 70 to 150
  saturation: number; // 0 to 160
  temperature: number; // -30 (cool) to +30 (warm)
  vignette: number; // 0 to 100
  grain: number; // 0 to 60
  halation?: number; // 0 to 60 warm film highlight bloom
  blur?: number; // 0 to 12 px gaussian softness
}

export type KeyframeEasing = 'linear' | 'ease_in' | 'ease_out' | 'ease_in_out' | 'hold';

export interface ClipKeyframe {
  id: string;
  timeSec: number; // Local clip time (0 .. clip.durationSec)
  opacity?: number; // 0 to 1
  scale?: number; // 0.3 to 3.0
  easing?: KeyframeEasing;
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
  playbackRate?: number; // 0.25 to 2.5
  videoVolume?: number; // 0 to 1 for native video audio
  videoMuted?: boolean;
  fitMode?: FitMode;
  opacity?: number; // 0 to 1 static base opacity (default 1)
  zoomScale?: number; // 0.5 to 2.5
  panX?: number; // -50 to +50 (% of frame)
  panY?: number; // -50 to +50 (% of frame)
  rotationDeg?: number; // -180 to +180
  flipH?: boolean;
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

export interface FilmProject {
  id: string;
  title: string;
  director: string;
  fps: 24 | 30;
  aspectRatio: AspectRatioMode;
  captionStyle?: CaptionStyle;
  captionConfig?: CaptionStyleConfig;
  characterBible?: string;
  brandOverlay?: BrandOverlayConfig;
  clips: ShotClip[];
  audioClips: AudioTrackClip[];
  subtitles: SubtitleCue[];
  markers?: TimelineMarker[];
}

export interface DirectorMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

export interface FlowCreditState {
  dailyCreditsRemaining: number;
  dailyCreditsMax: number;
  agentMessagesToday: number;
  agentDailyLimit: number;
  selectedImageModel: 'nano_banana_2' | 'nano_banana_3';
  selectedVideoModel: 'veo_omni_fast' | 'veo_omni_pro';
  selectedEditPlan: 'capcut_free' | 'capcut_pro';
  lastResetDate: string;
}
