export type Language = 'km' | 'en';

export type WorkspaceTab = 'timeline' | 'screenplay' | 'storyboard' | 'agent' | 'models';

export type AspectRatioMode = '2.39:1' | '16:9' | '9:16';

export type CameraMotion =
  | 'dolly_in'
  | 'dolly_out'
  | 'pan_left'
  | 'pan_right'
  | 'handheld'
  | 'static';

export type TransitionType = 'cut' | 'crossfade' | 'dip_black' | 'wipe_left';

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
}

export interface ShotClip {
  id: string;
  title: string;
  slugline: string;
  mediaType: 'image' | 'video';
  mediaUrl: string;
  durationSec: number;
  trimStartSec: number;
  playbackRate?: number; // 0.5 to 2.0
  flipH?: boolean;
  fadeOutSec?: number; // 0 to 2.0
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
}

export interface SubtitleCue {
  id: string;
  startTimeSec: number;
  endTimeSec: number;
  text: string;
}

export interface FilmProject {
  id: string;
  title: string;
  director: string;
  fps: 24 | 30;
  aspectRatio: AspectRatioMode;
  clips: ShotClip[];
  audioClips: AudioTrackClip[];
  subtitles: SubtitleCue[];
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
