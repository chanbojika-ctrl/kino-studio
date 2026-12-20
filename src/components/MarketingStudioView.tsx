import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AiEngineMode,
  AspectRatioMode,
  AudioTrackClip,
  BrandOverlayConfig,
  CameraMotion,
  FilmProject,
  FitMode,
  Language,
  LutPresetId,
  ShotClip,
  SubtitleCue,
} from '../types/cinema';
import { LUT_PRESETS } from '../data/starterProject';
import {
  KHMER_STAR_VOICES,
  findKhmerVoiceById,
  loadClonedVoices,
} from '../data/khmerVoices';
import { shapeVoiceAudioDataUrl } from '../utils/audioProcessor';
import { resolveMediaUrl, saveBlobToMediaStore } from '../utils/mediaStore';
import {
  LogoBgRemovalMode,
  LogoCornerPosition,
  getExportResolutionDimensions,
  processLogoToCanvas,
} from '../utils/logoProcessor';
import {
  ArrowRight,
  Check,
  Copy,
  Crop,
  Download,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Maximize2,
  Megaphone,
  MessageSquare,
  Pause,
  Play,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Target,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';

export type MarketingToolId =
  | 'listing_images'
  | 'short_drama_ad'
  | 'video_recreator'
  | 'product_swap'
  | 'product_shoot'
  | 'product_ads'
  | 'meta_reels_ads'
  | 'image_resizer'
  | 'reframe_video';

interface GeneratedMarketingShot {
  actBeat: string;
  title: string;
  slugline: string;
  shotSize: string;
  lens: string;
  cameraMove: string;
  lighting: string;
  dialogue: string;
  soundCue: string;
  durationSec: number;
  imagePrompt: string;
  videoPrompt: string;
}

interface MarketingCampaignOutput {
  campaignTitle: string;
  listingHeadline: string;
  listingBullets: string[];
  hooks: string[];
  adCopyKm: string;
  adCopyEn: string;
  hashtags: string[];
  ctaLine: string;
  suggestedLut: LutPresetId;
  brandCastingBible: string;
  studioPrompt: string;
  shots: GeneratedMarketingShot[];
}

interface MetaReelsAdsOutput {
  campaignName: string;
  metaPrimaryText: string;
  reelsHook3s: string;
  abTestHooks: string[];
  igCarouselSlides: Array<{ headline: string; body: string }>;
  messengerAutoReply: string;
  audienceTargeting: {
    locations: string;
    ageRange: string;
    interests: string[];
    placements: string[];
  };
  budgetStrategy: string;
  suggestedLut: LutPresetId;
  modelUsed?: string;
  shots: GeneratedMarketingShot[];
}

interface MarketingStudioViewProps {
  language: Language;
  project: FilmProject;
  preferredAiEngine?: AiEngineMode;
  onChangeAiEngine?: (engine: AiEngineMode) => void;
  onApplyBreakdown: (
    title: string,
    clips: ShotClip[],
    subtitles: SubtitleCue[],
    characterBible?: string,
    audioClips?: AudioTrackClip[]
  ) => void;
  onAddShot: (shot: ShotClip) => void;
  onUpdateClip: (id: string, patch: Partial<ShotClip>) => void;
  onChangeAspectRatio: (ratio: AspectRatioMode) => void;
  onUpdateBrandOverlay?: (overlay: BrandOverlayConfig) => void;
  onGoToTimeline: () => void;
}

interface ToolCatalogItem {
  id: MarketingToolId;
  titleEn: string;
  titleKm: string;
  subtitleEn: string;
  subtitleKm: string;
  accentGradient: string;
  icon: React.ComponentType<{ className?: string }>;
}

const TOOL_CATALOG: ToolCatalogItem[] = [
  {
    id: 'listing_images',
    titleEn: 'Listing images',
    titleKm: 'រូបភាពដាក់លក់',
    subtitleEn: 'Ready-to-list product images',
    subtitleKm: 'រូបភាពផលិតផលសម្រាប់ទីផ្សារអនឡាញ',
    accentGradient: 'from-sky-500/35 via-blue-600/20 to-[#14171D]',
    icon: ShoppingBag,
  },
  {
    id: 'short_drama_ad',
    titleEn: 'Short drama ad',
    titleKm: 'ភាពយន្តខ្លីផ្សព្វផ្សាយ',
    subtitleEn: 'Feature products in drama',
    subtitleKm: 'បញ្ចូលផលិតផលក្នុងសាច់រឿងខ្លី',
    accentGradient: 'from-amber-500/35 via-orange-600/20 to-[#14171D]',
    icon: Film,
  },
  {
    id: 'video_recreator',
    titleEn: 'Video recreator',
    titleKm: 'បង្កើតវីដេអូឡើងវិញ',
    subtitleEn: 'Create ads that pop',
    subtitleKm: 'រៀបចំប្លង់វីដេអូផ្សាយពាណិជ្ជកម្មល្បី',
    accentGradient: 'from-cyan-500/30 via-teal-600/20 to-[#14171D]',
    icon: RefreshCw,
  },
  {
    id: 'product_swap',
    titleEn: 'Product swap',
    titleKm: 'ផ្លាស់ប្ដូរផលិតផល',
    subtitleEn: 'Give products new looks',
    subtitleKm: 'ប្ដូរផលិតផលចូលក្នុងឈុតឆាកពិត',
    accentGradient: 'from-indigo-500/35 via-slate-600/20 to-[#14171D]',
    icon: Layers,
  },
  {
    id: 'product_shoot',
    titleEn: 'Product shoot',
    titleKm: 'ថតស្ទូឌីយោផលិតផល',
    subtitleEn: 'Show products in style',
    subtitleKm: 'ពន្លឺស្ទូឌីយោ និងរចនាបថពាណិជ្ជកម្ម',
    accentGradient: 'from-yellow-500/30 via-amber-700/20 to-[#14171D]',
    icon: Sparkles,
  },
  {
    id: 'product_ads',
    titleEn: 'Product ads',
    titleKm: 'ផ្សព្វផ្សាយផលិតផល',
    subtitleEn: 'Turn products into ads',
    subtitleKm: 'បំប្លែងផលិតផលទៅជាយុទ្ធនាការលក់',
    accentGradient: 'from-emerald-500/30 via-teal-700/20 to-[#14171D]',
    icon: Megaphone,
  },
  {
    id: 'meta_reels_ads',
    titleEn: 'Meta Reels & Ads',
    titleKm: 'Meta AI ផ្សាយ Reels',
    subtitleEn: 'FB/IG Reels, Carousel & DM bot',
    subtitleKm: 'អត្ថបទ FB/IG Reels & ឆ្លើយឆាត',
    accentGradient: 'from-blue-500/40 via-sky-700/25 to-[#14171D]',
    icon: Target,
  },
  {
    id: 'image_resizer',
    titleEn: 'Image resizer',
    titleKm: 'បំប្លែងទំហំរូបភាព',
    subtitleEn: 'One image, multiple sizes',
    subtitleKm: 'រូបភាពមួយ ចេញច្រើនទំហំស្វ័យប្រវត្តិ',
    accentGradient: 'from-blue-500/35 via-indigo-700/20 to-[#14171D]',
    icon: Maximize2,
  },
  {
    id: 'reframe_video',
    titleEn: 'Reframe video',
    titleKm: 'បំប្លែងស៊ុមវីដេអូ',
    subtitleEn: 'Fit videos to social ratios',
    subtitleKm: 'កែសមាមាត្រវីដេអូសម្រាប់ Reels / TikTok',
    accentGradient: 'from-rose-500/30 via-amber-700/20 to-[#14171D]',
    icon: Crop,
  },
];

const RESIZE_PRESETS = [
  { id: '1:1', label: '1:1 Square', platform: 'Shopee / IG Feed', w: 1080, h: 1080 },
  { id: '4:5', label: '4:5 Portrait', platform: 'Facebook / IG Portrait', w: 1080, h: 1350 },
  { id: '3:4', label: '3:4 Retail Card', platform: 'Lazada / E-Commerce', w: 1080, h: 1440 },
  { id: '4:3', label: '4:3 Classic', platform: 'Presentation / Web Card', w: 1440, h: 1080 },
  { id: '9:16', label: '9:16 Vertical', platform: 'TikTok / Reels / Shorts', w: 1080, h: 1920 },
  { id: '16:9', label: '16:9 Wide', platform: 'YouTube / Web Hero', w: 1920, h: 1080 },
  { id: '21:9', label: '21:9 UltraWide', platform: 'Storefront Cover Banner', w: 1920, h: 822 },
  { id: '2.39:1', label: '2.39:1 Scope', platform: 'Cinema Anamorphic Banner', w: 1920, h: 804 },
] as const;

const STUDIO_ASPECT_RATIOS: AspectRatioMode[] = [
  '1:1',
  '4:5',
  '4:3',
  '9:16',
  '16:9',
  '21:9',
  '2.39:1',
];

type BackdropStyleId = 'travertine' | 'ivory' | 'obsidian' | 'sunlit_amber';
type LightingStyleId = 'sunlit_stone' | 'softbox_clean' | 'wet_neon' | 'angkor_gold';

const BACKDROP_STYLES: Record<
  BackdropStyleId,
  { labelKm: string; labelEn: string; bgTop: string; bgBottom: string; textHex: string; badgeBg: string }
> = {
  travertine: {
    labelKm: 'ថ្មម៉ាបធម្មជាតិ Travertine',
    labelEn: 'Warm Travertine Stone',
    bgTop: '#EFE8DC',
    bgBottom: '#D6C9B6',
    textHex: '#18181B',
    badgeBg: '#18181B',
  },
  ivory: {
    labelKm: 'ស្ទូឌីយោពណ៌សភ្លឺ Marketplace',
    labelEn: 'Clean Ivory Marketplace',
    bgTop: '#FAFAFA',
    bgBottom: '#EAECEF',
    textHex: '#0F172A',
    badgeBg: '#B45309',
  },
  obsidian: {
    labelKm: 'ផ្ទៃខ្មៅប្រណីត Obsidian',
    labelEn: 'Luxury Dark Obsidian',
    bgTop: '#1A1D24',
    bgBottom: '#0B0C0E',
    textHex: '#F4F4F5',
    badgeBg: '#F59E0B',
  },
  sunlit_amber: {
    labelKm: 'ពន្លឺមាសព្រលឹម Sunset Gold',
    labelEn: 'Sunlit Golden Hour',
    bgTop: '#3B2814',
    bgBottom: '#16110C',
    textHex: '#FEF3C7',
    badgeBg: '#E5A93C',
  },
};

const LIGHTING_PRESETS: Record<
  LightingStyleId,
  { labelKm: string; labelEn: string; tint: string; spotColor: string; bgStart: string; bgEnd: string }
> = {
  sunlit_stone: {
    labelKm: 'ពន្លឺថ្ងៃធម្មជាតិលើថ្ម',
    labelEn: 'Golden Sunlit Stone',
    tint: 'rgba(245, 194, 107, 0.18)',
    spotColor: 'rgba(255, 224, 166, 0.42)',
    bgStart: '#3D3122',
    bgEnd: '#19140F',
  },
  softbox_clean: {
    labelKm: 'ពន្លឺ Softbox ស្ទូឌីយោស្អាត',
    labelEn: 'Studio Softbox Clean',
    tint: 'rgba(255, 255, 255, 0.1)',
    spotColor: 'rgba(241, 245, 249, 0.32)',
    bgStart: '#2A2F3A',
    bgEnd: '#111419',
  },
  wet_neon: {
    labelKm: 'តុរាត្រីប៉ះពន្លឺស្រទន់',
    labelEn: 'Nocturnal Wet Counter',
    tint: 'rgba(56, 189, 248, 0.16)',
    spotColor: 'rgba(14, 165, 233, 0.3)',
    bgStart: '#0F2233',
    bgEnd: '#090D14',
  },
  angkor_gold: {
    labelKm: 'ពន្លឺមាសអង្គរកក់ក្ដៅ',
    labelEn: 'Angkor Warm Amber',
    tint: 'rgba(229, 169, 60, 0.22)',
    spotColor: 'rgba(245, 158, 11, 0.38)',
    bgStart: '#36230F',
    bgEnd: '#120D08',
  },
};

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

function normalizeCameraMove(move: string): CameraMotion {
  const allowed: CameraMotion[] = ['dolly_in', 'dolly_out', 'pan_left', 'pan_right', 'handheld', 'static'];
  return allowed.includes(move as CameraMotion) ? (move as CameraMotion) : 'dolly_in';
}

function fileToBase64(file: File): Promise<{ base64: string; mime: string; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const commaIdx = dataUrl.indexOf(',');
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
      resolve({ base64, mime: file.type || 'image/png', dataUrl });
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png'): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Canvas export failed'));
    }, type, 0.94);
  });
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export const MarketingStudioView: React.FC<MarketingStudioViewProps> = ({
  language,
  project,
  preferredAiEngine = 'auto',
  onChangeAiEngine,
  onApplyBreakdown,
  onAddShot,
  onUpdateClip,
  onChangeAspectRatio,
  onUpdateBrandOverlay,
  onGoToTimeline,
}) => {
  const isKm = language === 'km';
  const [activeTool, setActiveTool] = useState<MarketingToolId>('listing_images');
  const [localAiEngine, setLocalAiEngine] = useState<AiEngineMode>(preferredAiEngine);
  const activeAiEngine = onChangeAiEngine ? preferredAiEngine : localAiEngine;
  const handleSelectAiEngine = (next: AiEngineMode) => {
    setLocalAiEngine(next);
    onChangeAiEngine?.(next);
  };

  // Shared product & campaign inputs
  const [productName, setProductName] = useState('');
  const [offerOrPrice, setOfferOrPrice] = useState('');
  const [targetAudience, setTargetAudience] = useState('');
  const [platform, setPlatform] = useState('TikTok / Facebook Reels');
  const [targetAspect, setTargetAspect] = useState<AspectRatioMode>('9:16');
  const [tone, setTone] = useState('');
  const [durationSec, setDurationSec] = useState(20);
  const [sourceDescription, setSourceDescription] = useState('');

  // Brand Logo 3D Cutout + Watermark state
  const [brandLogoUrl, setBrandLogoUrl] = useState<string>('');
  const [showBrandLogo, setShowBrandLogo] = useState<boolean>(false);
  const [logoBgMode, setLogoBgMode] = useState<LogoBgRemovalMode>('flood_auto');
  const [logoBgThreshold, setLogoBgThreshold] = useState<number>(42);
  const [logoEnable3D, setLogoEnable3D] = useState<boolean>(true);
  const [logoDepth3D, setLogoDepth3D] = useState<number>(6);
  const [logoPosition, setLogoPosition] = useState<LogoCornerPosition>('top_right');
  const [logoSizePct, setLogoSizePct] = useState<number>(24);
  const [processedLogoDataUrl, setProcessedLogoDataUrl] = useState<string>('');

  // Product image state
  const [productImgUrl, setProductImgUrl] = useState<string>('');
  const [productImgBase64, setProductImgBase64] = useState<string>('');
  const [productImgMime, setProductImgMime] = useState<string>('image/jpeg');

  // Listing / Shoot / Swap / Resizer visual state
  const [backdropStyle, setBackdropStyle] = useState<BackdropStyleId>('travertine');
  const [lightingStyle, setLightingStyle] = useState<LightingStyleId>('sunlit_stone');
  const [studioAspect, setStudioAspect] = useState<AspectRatioMode>('1:1');
  const [showPriceBadge, setShowPriceBadge] = useState(true);
  const [productScale, setProductScale] = useState(64);
  const [shadowDepth, setShadowDepth] = useState(58);

  // Swap scene state
  const [swapSceneUrl, setSwapSceneUrl] = useState<string>('');
  const [swapPosX, setSwapPosX] = useState(52);
  const [swapPosY, setSwapPosY] = useState(60);

  // Image Resizer state
  const [resizerFit, setResizerFit] = useState<'cover' | 'contain_blur' | 'contain_white'>('cover');
  const [resizerFocusX, setResizerFocusX] = useState(50);
  const [resizerFocusY, setResizerFocusY] = useState(50);
  const [resizedPreviews, setResizedPreviews] = useState<Record<string, string>>({});

  // Reframe Video state
  const [reframeSourceMode, setReframeSourceMode] = useState<'timeline' | 'upload'>('timeline');
  const [reframeClipId, setReframeClipId] = useState<string>(project.clips[0]?.id ?? '');
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState<string>('');
  const [uploadedVideoIdbUrl, setUploadedVideoIdbUrl] = useState<string>('');
  const [uploadedVideoDuration, setUploadedVideoDuration] = useState<number>(6);
  const [reframeRatio, setReframeRatio] = useState<AspectRatioMode>('9:16');
  const [reframeFitMode, setReframeFitMode] = useState<FitMode>('cover');
  const [reframePanX, setReframePanX] = useState(0);
  const [reframePanY, setReframePanY] = useState(0);
  const [reframeZoom, setReframeZoom] = useState(1.05);
  const [reframePlaying, setReframePlaying] = useState(false);
  const [reframeExporting, setReframeExporting] = useState(false);
  const [reframeExportPct, setReframeExportPct] = useState(0);

  // AI generation & feedback state
  const [selectedMktVoiceId, setSelectedMktVoiceId] = useState<string>('kh_pro_commercial');
  const [loading, setLoading] = useState(false);
  const [voLoading, setVoLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [campaignResult, setCampaignResult] = useState<MarketingCampaignOutput | null>(null);
  const [metaReelsResult, setMetaReelsResult] = useState<MetaReelsAdsOutput | null>(null);
  const [lastModelUsed, setLastModelUsed] = useState<string | null>(null);

  // Canvas & media refs
  const studioCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const reframeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const reframeVideoRef = useRef<HTMLVideoElement | null>(null);
  const reframeImgRef = useRef<HTMLImageElement | null>(null);
  const processedLogoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const reframeExportingRef = useRef(false);
  const productFileInputRef = useRef<HTMLInputElement | null>(null);
  const logoFileInputRef = useRef<HTMLInputElement | null>(null);
  const sceneFileInputRef = useRef<HTMLInputElement | null>(null);
  const videoFileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedToolMeta = useMemo(
    () => TOOL_CATALOG.find((t) => t.id === activeTool) ?? TOOL_CATALOG[0],
    [activeTool]
  );

  const activeTimelineClip = useMemo(
    () => project.clips.find((c) => c.id === reframeClipId) ?? project.clips[0] ?? null,
    [project.clips, reframeClipId]
  );

  const handleCopyText = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleUploadProductImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { base64, mime, dataUrl } = await fileToBase64(file);
      setProductImgUrl(dataUrl);
      setProductImgBase64(base64);
      setProductImgMime(mime);
      setStatusMessage(
        isKm ? 'បានផ្ទុករូបភាពផលិតផលរួចរាល់!' : 'Product image loaded into studio.'
      );
    } catch {
      setError(isKm ? 'មិនអាចអានឯកសាររូបភាពបានទេ។' : 'Could not read image file.');
    }
    e.target.value = '';
  };

  const handleUploadBrandLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { dataUrl } = await fileToBase64(file);
      setBrandLogoUrl(dataUrl);
      setShowBrandLogo(true);
      setStatusMessage(isKm ? 'បានផ្ទុកឡូហ្គោរួចរាល់!' : 'Brand logo loaded.');
    } catch {
      setError(isKm ? 'មិនអាចអានឡូហ្គោបានទេ។' : 'Could not load brand logo.');
    }
    e.target.value = '';
  };

  // Process logo transparently (remove background + add 3D depth) whenever logo or parameters change
  useEffect(() => {
    if (!brandLogoUrl) {
      processedLogoCanvasRef.current = null;
      setProcessedLogoDataUrl('');
      return;
    }
    let cancelled = false;
    loadImageElement(brandLogoUrl)
      .then((img) => {
        if (cancelled) return;
        const processedCanvas = processLogoToCanvas(img, {
          bgMode: logoBgMode,
          threshold: logoBgThreshold,
          enable3D: logoEnable3D,
          depth3D: logoDepth3D,
          autoCrop: true,
        });
        processedLogoCanvasRef.current = processedCanvas;
        setProcessedLogoDataUrl(processedCanvas.toDataURL('image/png'));
      })
      .catch(() => {
        if (!cancelled) {
          processedLogoCanvasRef.current = null;
          setProcessedLogoDataUrl('');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [brandLogoUrl, logoBgMode, logoBgThreshold, logoEnable3D, logoDepth3D]);

  // Helper: Draw clean transparent 3D logo onto any output canvas
  const drawProcessedLogoOverlay = useCallback(
    (ctx: CanvasRenderingContext2D, cw: number, ch: number) => {
      const logoCanvas = processedLogoCanvasRef.current;
      if (!showBrandLogo || !logoCanvas || logoCanvas.width === 0 || logoCanvas.height === 0) return;

      const baseDim = Math.min(cw, ch);
      const targetW = Math.round(baseDim * (logoSizePct / 100));
      const targetH = Math.round((targetW * logoCanvas.height) / Math.max(1, logoCanvas.width));
      const pad = Math.round(baseDim * 0.035);

      let lx = cw - targetW - pad;
      let ly = pad;
      if (logoPosition === 'top_left') {
        lx = pad;
        ly = pad;
      } else if (logoPosition === 'bottom_right') {
        lx = cw - targetW - pad;
        ly = ch - targetH - pad;
      } else if (logoPosition === 'bottom_left') {
        lx = pad;
        ly = ch - targetH - pad;
      }

      ctx.save();
      ctx.drawImage(logoCanvas, lx, ly, targetW, targetH);
      ctx.restore();
    },
    [showBrandLogo, logoPosition, logoSizePct]
  );

  const handleDownloadProcessedLogoPng = async () => {
    const logoCanvas = processedLogoCanvasRef.current;
    if (!logoCanvas) return;
    const blob = await canvasToBlob(logoCanvas, 'image/png');
    downloadBlob(blob, `Brand_3D_Logo_Transparent_${Date.now()}.png`);
    setStatusMessage(
      isKm
        ? 'បានទាញយកឡូហ្គោ 3D កាត់ផ្ទៃក្រោយ (Transparent PNG) រួចរាល់!'
        : 'Downloaded transparent 3D Logo PNG.'
    );
  };

  const handleUploadSwapScene = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { dataUrl } = await fileToBase64(file);
      setSwapSceneUrl(dataUrl);
    } catch {
      setError(isKm ? 'មិនអាចផ្ទុករូបភាពឈុតឆាកបានទេ។' : 'Could not load scene image.');
    }
    e.target.value = '';
  };

  const handleUploadReframeVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const idbUri = await saveBlobToMediaStore(file);
      const resolved = await resolveMediaUrl(idbUri);
      const probe = document.createElement('video');
      probe.preload = 'metadata';
      probe.src = resolved;
      probe.onloadedmetadata = () => {
        if (Number.isFinite(probe.duration) && probe.duration > 0) {
          setUploadedVideoDuration(Math.min(20, Math.max(2, Number(probe.duration.toFixed(1)))));
        }
      };
      setUploadedVideoIdbUrl(idbUri);
      setUploadedVideoUrl(resolved);
      setReframeSourceMode('upload');
      setReframePlaying(true);
    } catch {
      setError(isKm ? 'មិនអាចផ្ទុកឯកសារវីដេអូបានទេ។' : 'Could not load video file.');
    }
    e.target.value = '';
  };

  // Render Studio Canvas for Listing Images / Product Shoot / Product Swap
  useEffect(() => {
    if (
      activeTool !== 'listing_images' &&
      activeTool !== 'product_shoot' &&
      activeTool !== 'product_swap'
    ) {
      return;
    }
    const canvas = studioCanvasRef.current;
    if (!canvas) return;
    let cancelled = false;

    const renderStudio = async () => {
      const { w, h } = getExportResolutionDimensions(studioAspect, '1080p');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (activeTool === 'listing_images') {
        const theme = BACKDROP_STYLES[backdropStyle];
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, theme.bgTop);
        grad.addColorStop(1, theme.bgBottom);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Subtle studio floor horizon line
        ctx.fillStyle = 'rgba(0,0,0,0.06)';
        ctx.fillRect(0, h * 0.72, w, h * 0.28);

        // Soft studio glow
        const radial = ctx.createRadialGradient(w * 0.5, h * 0.42, 40, w * 0.5, h * 0.42, w * 0.56);
        radial.addColorStop(0, 'rgba(255,255,255,0.28)');
        radial.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = radial;
        ctx.fillRect(0, 0, w, h);

        if (productImgUrl) {
          try {
            const img = await loadImageElement(productImgUrl);
          if (cancelled) return;
          const maxBoxW = w * (productScale / 100);
          const maxBoxH = h * (productScale / 100) * 0.85;
          const imgRatio = img.width / Math.max(1, img.height);
          let drawW = maxBoxW;
          let drawH = drawW / imgRatio;
          if (drawH > maxBoxH) {
            drawH = maxBoxH;
            drawW = drawH * imgRatio;
          }
          const dx = (w - drawW) / 2;
          const dy = (h - drawH) / 2 - h * 0.04;

          // Ground ellipse shadow
          ctx.save();
          ctx.fillStyle = `rgba(0,0,0,${(shadowDepth / 100) * 0.42})`;
          ctx.filter = 'blur(26px)';
          ctx.beginPath();
          ctx.ellipse(w / 2, dy + drawH + 18, drawW * 0.42, 26, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // Product card frame with subtle radius + drop shadow
          ctx.save();
          ctx.shadowColor = `rgba(0,0,0,${(shadowDepth / 100) * 0.45})`;
          ctx.shadowBlur = 34;
          ctx.shadowOffsetY = 18;
          ctx.beginPath();
          ctx.roundRect(dx, dy, drawW, drawH, 24);
          ctx.clip();
          ctx.drawImage(img, dx, dy, drawW, drawH);
          ctx.restore();
          } catch {
            // Graceful fallback frame
          }
        }

        if (showPriceBadge && (productName.trim() || offerOrPrice.trim())) {
          // Clean bottom typography strip scaled responsively to frame width/height
          ctx.save();
          const titleSize = Math.max(24, Math.min(40, Math.round(Math.min(w, h) * 0.036)));
          const badgeFontSize = Math.max(18, Math.min(28, Math.round(Math.min(w, h) * 0.026)));
          ctx.fillStyle = theme.textHex;
          ctx.font = `700 ${titleSize}px "Plus Jakarta Sans", "Noto Sans Khmer", sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(productName.trim().slice(0, 38), w / 2, h - (offerOrPrice.trim() ? 98 : 48));

          if (offerOrPrice.trim()) {
            ctx.font = `600 ${badgeFontSize}px "Plus Jakarta Sans", "Noto Sans Khmer", sans-serif`;
            const badgeText = offerOrPrice.trim().slice(0, 36);
            const metrics = ctx.measureText(badgeText);
            const bw = metrics.width + 48;
            const bh = badgeFontSize + 22;
            const bx = (w - bw) / 2;
            const by = h - bh - 24;
            ctx.fillStyle = theme.badgeBg;
            ctx.beginPath();
            ctx.roundRect(bx, by, bw, bh, 10);
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText(badgeText, w / 2, by + bh * 0.68);
          }
          ctx.restore();
        }
      } else if (activeTool === 'product_shoot') {
        const preset = LIGHTING_PRESETS[lightingStyle];
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, preset.bgStart);
        grad.addColorStop(1, preset.bgEnd);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Directional studio softbox beam
        const beam = ctx.createRadialGradient(w * 0.35, h * 0.25, 20, w * 0.48, h * 0.48, w * 0.7);
        beam.addColorStop(0, preset.spotColor);
        beam.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = beam;
        ctx.fillRect(0, 0, w, h);

        // Horizon studio surface
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(0, h * 0.7, w, h * 0.3);

        if (productImgUrl) {
          try {
            const img = await loadImageElement(productImgUrl);
          if (cancelled) return;
          const maxBox = w * (productScale / 100);
          const imgRatio = img.width / Math.max(1, img.height);
          let drawW = maxBox;
          let drawH = drawW / imgRatio;
          if (drawH > maxBox) {
            drawH = maxBox;
            drawW = drawH * imgRatio;
          }
          const dx = (w - drawW) / 2;
          const dy = (h - drawH) / 2 - 20;

          ctx.save();
          ctx.fillStyle = `rgba(0,0,0,${(shadowDepth / 100) * 0.65})`;
          ctx.filter = 'blur(30px)';
          ctx.beginPath();
          ctx.ellipse(w / 2 + 24, dy + drawH + 14, drawW * 0.45, 24, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          ctx.save();
          ctx.beginPath();
          ctx.roundRect(dx, dy, drawW, drawH, 20);
          ctx.clip();
          ctx.drawImage(img, dx, dy, drawW, drawH);
          ctx.fillStyle = preset.tint;
          ctx.fillRect(dx, dy, drawW, drawH);
          ctx.restore();
          } catch {
            // Ignore broken URL
          }
        }
      } else if (activeTool === 'product_swap') {
        ctx.fillStyle = '#0E1014';
        ctx.fillRect(0, 0, w, h);

        if (swapSceneUrl) {
          try {
            const scene = await loadImageElement(swapSceneUrl);
            if (cancelled) return;
            const sRatio = scene.width / Math.max(1, scene.height);
            const cRatio = w / h;
            let sw = w;
            let sh = h;
            let sx = 0;
            let sy = 0;
            if (sRatio > cRatio) {
              sw = h * sRatio;
              sx = (w - sw) / 2;
            } else {
              sh = w / sRatio;
              sy = (h - sh) / 2;
            }
            ctx.drawImage(scene, sx, sy, sw, sh);
          } catch {
            // Ignore
          }
        }

        if (!productImgUrl) {
          return;
        }
        try {
          const prod = await loadImageElement(productImgUrl);
          if (cancelled) return;
          const maxBox = Math.min(w, h) * ((productScale * 0.68) / 100);
          const pRatio = prod.width / Math.max(1, prod.height);
          let pw = maxBox;
          let ph = pw / pRatio;
          if (ph > maxBox) {
            ph = maxBox;
            pw = ph * pRatio;
          }
          const cx = (w * swapPosX) / 100;
          const cy = (h * swapPosY) / 100;
          const dx = cx - pw / 2;
          const dy = cy - ph / 2;

          ctx.save();
          ctx.fillStyle = `rgba(0,0,0,${(shadowDepth / 100) * 0.6})`;
          ctx.filter = 'blur(22px)';
          ctx.beginPath();
          ctx.ellipse(cx, dy + ph + 8, pw * 0.44, 18, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,0.45)';
          ctx.shadowBlur = 24;
          ctx.beginPath();
          ctx.roundRect(dx, dy, pw, ph, 16);
          ctx.clip();
          ctx.drawImage(prod, dx, dy, pw, ph);
          ctx.restore();
        } catch {
          // Ignore
        }
      }

      // Clean transparent 3D Brand Logo cutout (no background box)
      drawProcessedLogoOverlay(ctx, w, h);
    };

    renderStudio();
    return () => {
      cancelled = true;
    };
  }, [
    activeTool,
    productImgUrl,
    swapSceneUrl,
    backdropStyle,
    lightingStyle,
    studioAspect,
    showPriceBadge,
    productName,
    offerOrPrice,
    productScale,
    shadowDepth,
    swapPosX,
    swapPosY,
    processedLogoDataUrl,
    drawProcessedLogoOverlay,
  ]);

  // Helper to draw an image into a target canvas ratio for Image Resizer
  const renderResizedDataUrl = useCallback(
    (img: HTMLImageElement, targetW: number, targetH: number): string => {
      const off = document.createElement('canvas');
      off.width = targetW;
      off.height = targetH;
      const ctx = off.getContext('2d');
      if (!ctx) return '';

      const imgRatio = img.width / Math.max(1, img.height);
      const boxRatio = targetW / targetH;
      const fx = resizerFocusX / 100;
      const fy = resizerFocusY / 100;

      if (resizerFit === 'cover') {
        let dw = targetW;
        let dh = targetH;
        let dx = 0;
        let dy = 0;
        if (imgRatio > boxRatio) {
          dw = targetH * imgRatio;
          dx = -(dw - targetW) * fx;
        } else {
          dh = targetW / imgRatio;
          dy = -(dh - targetH) * fy;
        }
        ctx.drawImage(img, dx, dy, dw, dh);
      } else {
        if (resizerFit === 'contain_blur') {
          let bw = targetW;
          let bh = targetH;
          if (imgRatio > boxRatio) {
            bw = targetH * imgRatio;
          } else {
            bh = targetW / imgRatio;
          }
          ctx.save();
          ctx.filter = 'blur(28px) brightness(0.65)';
          ctx.drawImage(img, (targetW - bw) / 2 - 20, (targetH - bh) / 2 - 20, bw + 40, bh + 40);
          ctx.restore();
        } else {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, targetW, targetH);
        }

        const padFactor = resizerFit === 'contain_white' ? 0.88 : 0.94;
        const maxW = targetW * padFactor;
        const maxH = targetH * padFactor;
        let dw = maxW;
        let dh = dw / imgRatio;
        if (dh > maxH) {
          dh = maxH;
          dw = dh * imgRatio;
        }
        ctx.drawImage(img, (targetW - dw) / 2, (targetH - dh) / 2, dw, dh);
      }

      drawProcessedLogoOverlay(ctx, targetW, targetH);

      return off.toDataURL('image/png');
    },
    [resizerFit, resizerFocusX, resizerFocusY, drawProcessedLogoOverlay]
  );

  // Update Image Resizer thumbnails automatically
  useEffect(() => {
    if (activeTool !== 'image_resizer' || !productImgUrl) {
      if (activeTool === 'image_resizer') setResizedPreviews({});
      return;
    }
    let cancelled = false;
    loadImageElement(productImgUrl)
      .then((img) => {
        if (cancelled) return;
        const next: Record<string, string> = {};
        RESIZE_PRESETS.forEach((p) => {
          const previewW = 360;
          const previewH = Math.round((previewW * p.h) / p.w);
          next[p.id] = renderResizedDataUrl(img, previewW, previewH);
        });
        setResizedPreviews(next);
      })
      .catch(() => {
        // Ignore
      });
    return () => {
      cancelled = true;
    };
  }, [activeTool, productImgUrl, renderResizedDataUrl, processedLogoDataUrl]);

  // Reframe Video source binding
  useEffect(() => {
    if (activeTool !== 'reframe_video') return;
    let cancelled = false;

    const bindSource = async () => {
      if (reframeSourceMode === 'upload' && uploadedVideoUrl) {
        if (reframeVideoRef.current) {
          reframeVideoRef.current.src = uploadedVideoUrl;
          reframeVideoRef.current.loop = true;
          reframeVideoRef.current.muted = true;
          if (reframePlaying) reframeVideoRef.current.play().catch(() => {});
        }
        return;
      }
      if (!activeTimelineClip) return;
      const resolved = await resolveMediaUrl(activeTimelineClip.mediaUrl);
      if (cancelled || !resolved) return;

      if (activeTimelineClip.mediaType === 'video') {
        if (reframeVideoRef.current) {
          if (reframeVideoRef.current.src !== resolved) {
            reframeVideoRef.current.src = resolved;
          }
          reframeVideoRef.current.loop = true;
          reframeVideoRef.current.muted = true;
          if (reframePlaying) reframeVideoRef.current.play().catch(() => {});
          else reframeVideoRef.current.pause();
        }
      } else {
        try {
          const img = await loadImageElement(resolved);
          if (!cancelled) reframeImgRef.current = img;
        } catch {
          // Ignore
        }
      }
    };

    bindSource();
    return () => {
      cancelled = true;
    };
  }, [activeTool, reframeSourceMode, uploadedVideoUrl, activeTimelineClip, reframePlaying]);

  // Reframe Video live canvas loop
  useEffect(() => {
    if (activeTool !== 'reframe_video') return;
    let rafId = 0;

    const drawReframe = () => {
      const canvas = reframeCanvasRef.current;
      if (canvas) {
        const ratioMap: Record<AspectRatioMode, [number, number]> = {
          '9:16': [540, 960],
          '4:5': [640, 800],
          '1:1': [720, 720],
          '4:3': [960, 720],
          '16:9': [960, 540],
          '21:9': [1050, 450],
          '2.39:1': [960, 402],
        };
        const [cw, ch] = ratioMap[reframeRatio] || [540, 960];
        if (canvas.width !== cw || canvas.height !== ch) {
          canvas.width = cw;
          canvas.height = ch;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#07080A';
          ctx.fillRect(0, 0, cw, ch);

          const isVideoSource =
            (reframeSourceMode === 'upload' && Boolean(uploadedVideoUrl)) ||
            activeTimelineClip?.mediaType === 'video';
          const sourceEl: HTMLVideoElement | HTMLImageElement | null = isVideoSource
            ? reframeVideoRef.current
            : reframeImgRef.current;

          const sw =
            sourceEl instanceof HTMLVideoElement
              ? sourceEl.videoWidth
              : sourceEl instanceof HTMLImageElement
                ? sourceEl.naturalWidth
                : 0;
          const sh =
            sourceEl instanceof HTMLVideoElement
              ? sourceEl.videoHeight
              : sourceEl instanceof HTMLImageElement
                ? sourceEl.naturalHeight
                : 0;

          if (sourceEl && sw > 0 && sh > 0) {
            const sRatio = sw / sh;
            const dRatio = cw / ch;

            if (reframeFitMode === 'contain_blur') {
              let bw = cw;
              let bh = ch;
              if (sRatio > dRatio) bw = ch * sRatio;
              else bh = cw / sRatio;
              ctx.save();
              ctx.filter = 'blur(26px) brightness(0.55)';
              ctx.drawImage(sourceEl, (cw - bw) / 2 - 20, (ch - bh) / 2 - 20, bw + 40, bh + 40);
              ctx.restore();
            }

            let dw = cw;
            let dh = ch;
            if (reframeFitMode === 'cover') {
              if (sRatio > dRatio) dw = ch * sRatio;
              else dh = cw / sRatio;
            } else {
              if (sRatio > dRatio) {
                dw = cw;
                dh = cw / sRatio;
              } else {
                dh = ch;
                dw = ch * sRatio;
              }
            }

            const zoomedW = dw * reframeZoom;
            const zoomedH = dh * reframeZoom;
            const offsetX = (reframePanX / 100) * cw;
            const offsetY = (reframePanY / 100) * ch;
            ctx.drawImage(
              sourceEl,
              (cw - zoomedW) / 2 + offsetX,
              (ch - zoomedH) / 2 + offsetY,
              zoomedW,
              zoomedH
            );
          }

          // Social safe-zone guides for 9:16 Reels / TikTok (hidden while exporting video)
          if (reframeRatio === '9:16' && !reframeExportingRef.current) {
            ctx.save();
            ctx.strokeStyle = 'rgba(229, 169, 60, 0.38)';
            ctx.setLineDash([6, 6]);
            ctx.lineWidth = 1.5;
            ctx.strokeRect(24, 96, cw - 92, ch - 270);
            ctx.restore();
          }

          // Clean transparent 3D Brand Logo overlay on Reframe Video monitor
          drawProcessedLogoOverlay(ctx, cw, ch);
        }
      }
      rafId = requestAnimationFrame(drawReframe);
    };

    rafId = requestAnimationFrame(drawReframe);
    return () => cancelAnimationFrame(rafId);
  }, [
    activeTool,
    reframeSourceMode,
    uploadedVideoUrl,
    activeTimelineClip,
    reframeRatio,
    reframeFitMode,
    reframePanX,
    reframePanY,
    reframeZoom,
    processedLogoDataUrl,
    drawProcessedLogoOverlay,
  ]);

  // Download single or all Image Resizer PNGs at full pixel resolution
  const handleDownloadResizedPreset = async (preset: (typeof RESIZE_PRESETS)[number]) => {
    if (!productImgUrl) return;
    try {
      const img = await loadImageElement(productImgUrl);
      const off = document.createElement('canvas');
      off.width = preset.w;
      off.height = preset.h;
      const ctx = off.getContext('2d');
      if (!ctx) return;

      const dataUrl = renderResizedDataUrl(img, preset.w, preset.h);
      const fullImg = await loadImageElement(dataUrl);
      ctx.drawImage(fullImg, 0, 0, preset.w, preset.h);
      const blob = await canvasToBlob(off, 'image/png');
      downloadBlob(blob, `${(productName || 'product').replace(/\s+/g, '_')}_${preset.id.replace(':', 'x')}.png`);
    } catch {
      setError(isKm ? 'មិនអាចទាញយករូបភាពបានទេ។' : 'Failed to export resized image.');
    }
  };

  const handleDownloadAllSizes = async () => {
    setStatusMessage(
      isKm
        ? `កំពុងទាញយកគ្រប់ទំហំទាំង ${RESIZE_PRESETS.length}...`
        : `Exporting all ${RESIZE_PRESETS.length} preset sizes...`
    );
    for (const preset of RESIZE_PRESETS) {
      await handleDownloadResizedPreset(preset);
    }
    setStatusMessage(
      isKm
        ? `បានទាញយករូបភាពទាំង ${RESIZE_PRESETS.length} ទំហំរួចរាល់!`
        : `Downloaded all ${RESIZE_PRESETS.length} PNG sizes.`
    );
  };

  const handleAddResizedPresetToTimeline = async (preset: (typeof RESIZE_PRESETS)[number]) => {
    if (!productImgUrl) return;
    try {
      const img = await loadImageElement(productImgUrl);
      const dataUrl = renderResizedDataUrl(img, preset.w, preset.h);
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const idbUri = await saveBlobToMediaStore(blob);

      if (preset.id !== '3:4') {
        onChangeAspectRatio(preset.id as AspectRatioMode);
      }
      onAddShot({
        id: `mkt-resize-${Date.now()}`,
        title: `${productName.trim() || 'Resized Ad'} · ${preset.id}`,
        slugline: `RESIZE · ${preset.id}`,
        mediaType: 'image',
        mediaUrl: idbUri,
        durationSec: 4.5,
        trimStartSec: 0,
        fitMode: 'cover',
        shotSize: 'MS',
        lens: '50mm Commercial',
        cameraMove: 'dolly_in',
        motionIntensity: 32,
        transitionIn: 'crossfade',
        transitionDurationSec: 0.5,
        lighting: preset.platform,
        dialogue: offerOrPrice.trim(),
        titleOverlay: '',
        titlePosition: 'none',
        visualPrompt: `Multi-ratio ${preset.label} marketing creative`,
        grade: { lut: 'rec709', ...LUT_PRESETS.rec709.grade },
      });
      setStatusMessage(
        isKm
          ? `បានបញ្ចូលទំហំ ${preset.id} ទៅ Timeline រួចរាល់!`
          : `Added ${preset.id} creative to Timeline.`
      );
      onGoToTimeline();
    } catch {
      setError(isKm ? 'មិនអាចបញ្ជូនទៅ Timeline បានទេ។' : 'Failed to send resized frame to Timeline.');
    }
  };

  // Export Studio Canvas (Listing / Shoot / Swap)
  const handleDownloadStudioCanvas = async () => {
    const canvas = studioCanvasRef.current;
    if (!canvas) return;
    const blob = await canvasToBlob(canvas, 'image/png');
    downloadBlob(blob, `${activeTool}_${studioAspect.replace(':', 'x')}_${Date.now()}.png`);
    setStatusMessage(isKm ? 'បានរក្សាទុករូបភាព PNG រួចរាល់។' : 'PNG exported cleanly.');
  };

  const handleAddStudioCanvasToTimeline = async () => {
    const canvas = studioCanvasRef.current;
    if (!canvas) return;
    const blob = await canvasToBlob(canvas, 'image/png');
    const idbUri = await saveBlobToMediaStore(blob);
    const titleLabel = productName.trim() || selectedToolMeta.titleEn;

    onChangeAspectRatio(studioAspect);
    onAddShot({
      id: `mkt-shot-${Date.now()}`,
      title: titleLabel,
      slugline: `STUDIO · ${selectedToolMeta.titleEn.toUpperCase()} (${studioAspect})`,
      mediaType: 'image',
      mediaUrl: idbUri,
      durationSec: 4.5,
      trimStartSec: 0,
      fitMode: 'cover',
      shotSize: 'CU',
      lens: '85mm Macro Studio',
      cameraMove: 'dolly_in',
      motionIntensity: 38,
      transitionIn: 'crossfade',
      transitionDurationSec: 0.6,
      lighting: LIGHTING_PRESETS[lightingStyle].labelEn,
      dialogue: offerOrPrice.trim(),
      titleOverlay: '',
      titlePosition: 'none',
      visualPrompt: campaignResult?.studioPrompt || `Studio product photography of ${titleLabel}`,
      grade: { lut: 'rec709', ...LUT_PRESETS.rec709.grade },
    });
    setStatusMessage(
      isKm ? 'បានបញ្ចូលឈុតផលិតផលទៅ Timeline រួចរាល់!' : 'Added studio frame to Timeline.'
    );
    onGoToTimeline();
  };

  const syncBrandOverlayToProject = useCallback(async () => {
    if (!onUpdateBrandOverlay) return;
    if (!brandLogoUrl) {
      onUpdateBrandOverlay({
        enabled: false,
        logoUrl: '',
        bgMode: logoBgMode,
        threshold: logoBgThreshold,
        enable3D: logoEnable3D,
        depth3D: logoDepth3D,
        position: logoPosition,
        sizePct: Math.min(34, Math.max(12, Math.round(logoSizePct * 0.85))),
        opacity: 0.98,
      });
      return;
    }
    let persistedLogoUrl = brandLogoUrl;
    if (brandLogoUrl.startsWith('data:')) {
      try {
        const res = await fetch(brandLogoUrl);
        const blob = await res.blob();
        persistedLogoUrl = await saveBlobToMediaStore(blob);
      } catch {
        // Keep data URL fallback
      }
    }
    onUpdateBrandOverlay({
      enabled: showBrandLogo,
      logoUrl: persistedLogoUrl,
      bgMode: logoBgMode,
      threshold: logoBgThreshold,
      enable3D: logoEnable3D,
      depth3D: logoDepth3D,
      position: logoPosition,
      sizePct: Math.min(34, Math.max(12, Math.round(logoSizePct * 0.85))),
      opacity: 0.98,
    });
    setStatusMessage(
      isKm
        ? 'បានដាក់ឡូហ្គោ 3D គ្មានផ្ទៃក្រោយលើគ្រប់ឈុតវីដេអូ Timeline និងការនាំចេញរួចរាល់!'
        : '3D transparent logo applied to Timeline Monitor & Export.'
    );
  }, [
    onUpdateBrandOverlay,
    brandLogoUrl,
    showBrandLogo,
    logoBgMode,
    logoBgThreshold,
    logoEnable3D,
    logoDepth3D,
    logoPosition,
    logoSizePct,
    isKm,
  ]);

  const handleDownloadReframeSnapshot = async () => {
    const canvas = reframeCanvasRef.current;
    if (!canvas) return;
    const prevExport = reframeExportingRef.current;
    reframeExportingRef.current = true;
    await new Promise((r) => setTimeout(r, 40));
    const blob = await canvasToBlob(canvas, 'image/png');
    reframeExportingRef.current = prevExport;
    downloadBlob(blob, `reframe_${reframeRatio.replace(':', 'x')}_${Date.now()}.png`);
    setStatusMessage(
      isKm ? 'បានទាញយករូបភាពស៊ុមបច្ចុប្បន្ន PNG រួចរាល់!' : 'Exported reframed PNG snapshot.'
    );
  };

  const handleExportReframeVideo = async () => {
    const canvas = reframeCanvasRef.current;
    if (!canvas || reframeExporting) return;
    setError(null);
    setReframeExporting(true);
    setReframeExportPct(0);
    reframeExportingRef.current = true;

    try {
      const targetDur =
        reframeSourceMode === 'upload' && uploadedVideoUrl
          ? Math.min(15, Math.max(3, uploadedVideoDuration))
          : Math.min(12, Math.max(3, activeTimelineClip?.durationSec ?? 4.5));

      const vidEl = reframeVideoRef.current;
      if (vidEl && vidEl.src) {
        vidEl.currentTime = 0;
        vidEl.muted = true;
        await vidEl.play().catch(() => {});
        setReframePlaying(true);
      }

      const stream = canvas.captureStream(30);
      const mimeTypes = [
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
      ];
      const chosenMime = mimeTypes.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
      const ext = chosenMime.includes('mp4') ? 'mp4' : 'webm';
      const chunks: BlobPart[] = [];
      const rec = new MediaRecorder(stream, {
        mimeType: chosenMime,
        videoBitsPerSecond: 6_500_000,
      });
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      const stopped = new Promise<Blob>((resolve) => {
        rec.onstop = () => resolve(new Blob(chunks, { type: chosenMime }));
      });

      rec.start(200);
      const started = performance.now();
      while (true) {
        const elapsed = (performance.now() - started) / 1000;
        const pct = Math.min(100, Math.round((elapsed / targetDur) * 100));
        setReframeExportPct(pct);
        if (elapsed >= targetDur) break;
        await new Promise((r) => setTimeout(r, 60));
      }

      rec.stop();
      const outBlob = await stopped;
      downloadBlob(outBlob, `reframe_${reframeRatio.replace(':', 'x')}_${Date.now()}.${ext}`);
      setStatusMessage(
        isKm
          ? `បាននាំចេញវីដេអូ ${reframeRatio} (.${ext}) រួចរាល់!`
          : `Exported ${reframeRatio} reframed video (.${ext}).`
      );
    } catch {
      setError(
        isKm
          ? 'មិនអាចនាំចេញវីដេអូ Reframe ក្នុងកម្មវិធីរុករកនេះបានទេ។'
          : 'Reframe video export failed in this browser.'
      );
    } finally {
      reframeExportingRef.current = false;
      setReframeExporting(false);
      setReframeExportPct(0);
    }
  };

  // Apply Reframe Video settings directly to Timeline across all 7 ratios
  const handleApplyReframeToTimeline = async () => {
    await syncBrandOverlayToProject();
    onChangeAspectRatio(reframeRatio);

    if (reframeSourceMode === 'upload' && uploadedVideoIdbUrl) {
      onAddShot({
        id: `reframe-${Date.now()}`,
        title: productName.trim() || (isKm ? 'វីដេអូបំប្លែងស៊ុម' : 'Reframed Social Clip'),
        slugline: `SOCIAL ${reframeRatio}`,
        mediaType: 'video',
        mediaUrl: uploadedVideoIdbUrl,
        durationSec: uploadedVideoDuration,
        sourceDurationSec: uploadedVideoDuration,
        trimStartSec: 0,
        fitMode: reframeFitMode,
        panX: reframePanX,
        panY: reframePanY,
        zoomScale: reframeZoom,
        shotSize: 'MS',
        lens: '35mm Social Frame',
        cameraMove: 'static',
        motionIntensity: 20,
        transitionIn: 'cut',
        transitionDurationSec: 0.4,
        lighting: 'Reframed social deliverable',
        dialogue: '',
        titleOverlay: '',
        titlePosition: 'none',
        visualPrompt: `Reframed ${reframeRatio} social video cut`,
        grade: { lut: 'rec709', ...LUT_PRESETS.rec709.grade },
      });
    } else if (activeTimelineClip) {
      onUpdateClip(activeTimelineClip.id, {
        fitMode: reframeFitMode,
        panX: reframePanX,
        panY: reframePanY,
        zoomScale: reframeZoom,
      });
    }

    setStatusMessage(
      isKm ? 'បានអនុវត្តស៊ុមថ្មីទៅ Timeline រួចរាល់!' : 'Reframe applied to Timeline.'
    );
    onGoToTimeline();
  };

  // Generate AI Marketing Campaign via /api/marketing/generate or /api/meta-ai/reels-ads
  const handleGenerateMarketingAI = async () => {
    setError(null);
    setStatusMessage(null);
    if (!productName.trim() && !sourceDescription.trim()) {
      setError(
        isKm
          ? 'សូមបញ្ចូលឈ្មោះផលិតផល ឬព័ត៌មានលម្អិតជាមុនសិន។'
          : 'Please enter a product name or campaign notes first.'
      );
      return;
    }
    setLoading(true);
    try {
      if (activeTool === 'meta_reels_ads') {
        const resp = await fetch('/api/meta-ai/reels-ads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            productName: productName.trim(),
            offerOrPrice: offerOrPrice.trim(),
            targetAudience: targetAudience.trim(),
            aspectRatio: targetAspect,
            tone,
            sourceDescription: sourceDescription.trim(),
            productImageBase64: productImgBase64 || undefined,
            productImageMime: productImgBase64 ? productImgMime : undefined,
            language,
            aiEngine: activeAiEngine,
          }),
        });
        const data = (await resp.json()) as MetaReelsAdsOutput & { error?: string };
        if (!resp.ok) {
          throw new Error(data.error || 'Failed to generate Meta Reels & Ads launch kit.');
        }
        setMetaReelsResult(data);
        setLastModelUsed(data.modelUsed || null);
        if (Array.isArray(data.shots) && data.shots.length > 0) {
          setCampaignResult((prev) => ({
            campaignTitle: data.campaignName || prev?.campaignTitle || productName,
            listingHeadline: data.reelsHook3s || prev?.listingHeadline || productName,
            listingBullets: prev?.listingBullets || [],
            hooks: data.abTestHooks || prev?.hooks || [],
            adCopyKm: data.metaPrimaryText || prev?.adCopyKm || '',
            adCopyEn: prev?.adCopyEn || '',
            hashtags: prev?.hashtags || [],
            ctaLine: offerOrPrice || prev?.ctaLine || '',
            suggestedLut: data.suggestedLut || 'angkor_amber',
            brandCastingBible: prev?.brandCastingBible || '',
            studioPrompt: prev?.studioPrompt || '',
            shots: data.shots,
          }));
        }
        setStatusMessage(
          isKm
            ? `បានបង្កើតឈុតផ្សាយ Meta Reels & FB Ads រួចរាល់ (${data.modelUsed || 'AI'})!`
            : `Meta Reels & Ads kit generated (${data.modelUsed || 'AI'}).`
        );
        return;
      }

      const resp = await fetch('/api/marketing/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toolMode: activeTool,
          productName: productName.trim(),
          targetAudience: targetAudience.trim(),
          offerOrPrice: offerOrPrice.trim(),
          goal: activeTool === 'short_drama_ad' ? 'Emotional storytelling brand recall' : 'High-converting sales & clicks',
          platform,
          aspectRatio: targetAspect,
          tone,
          durationSec,
          sourceDescription: sourceDescription.trim(),
          lightingPreset: LIGHTING_PRESETS[lightingStyle].labelEn,
          productImageBase64: productImgBase64 || undefined,
          productImageMime: productImgBase64 ? productImgMime : undefined,
          language,
          aiEngine: activeAiEngine,
        }),
      });
      const data = (await resp.json()) as MarketingCampaignOutput & { modelUsed?: string; error?: string };
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to generate marketing campaign.');
      }
      setCampaignResult(data);
      setLastModelUsed(data.modelUsed || null);
      setStatusMessage(
        isKm
          ? `បានបង្កើតខ្លឹមសារទីផ្សារ និងប្លង់ថតរួចរាល់ (${data.modelUsed || 'AI'})!`
          : `Marketing campaign generated (${data.modelUsed || 'AI'}).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Marketing generation failed');
    } finally {
      setLoading(false);
    }
  };

  // Send generated ad shots (and optional AI TTS voiceovers) straight to Timeline
  const handleLoadCampaignToTimeline = async (withVoiceover: boolean) => {
    if (!campaignResult || !Array.isArray(campaignResult.shots) || campaignResult.shots.length === 0) {
      return;
    }

    setError(null);
    const lutKey: LutPresetId = LUT_PRESETS[campaignResult.suggestedLut]
      ? campaignResult.suggestedLut
      : 'angkor_amber';
    const baseGrade = LUT_PRESETS[lutKey].grade;

    // Save uploaded product photo into IndexedDB if base64/dataUrl so Timeline preserves it offline
    let persistentMediaUrl = productImgUrl;
    if (productImgUrl.startsWith('data:')) {
      try {
        const res = await fetch(productImgUrl);
        const blob = await res.blob();
        persistentMediaUrl = await saveBlobToMediaStore(blob);
      } catch {
        persistentMediaUrl = '';
      }
    }

    const newClips: ShotClip[] = campaignResult.shots.map((s, idx) => ({
      id: `mkt-ad-${Date.now()}-${idx}`,
      title: s.title || `Ad Shot ${idx + 1}`,
      slugline: s.slugline || s.actBeat || `BEAT ${idx + 1}`,
      mediaType: 'image',
      mediaUrl: persistentMediaUrl,
      durationSec: Math.min(8, Math.max(2.5, Number(s.durationSec) || 4)),
      trimStartSec: 0,
      fitMode: 'cover',
      shotSize: s.shotSize || 'MS',
      lens: s.lens || '35mm Anamorphic',
      cameraMove: normalizeCameraMove(s.cameraMove),
      motionIntensity: 55,
      transitionIn: idx === 0 ? 'dip_black' : 'crossfade',
      transitionDurationSec: 0.45,
      lighting: s.lighting || 'Natural commercial daylight',
      dialogue: s.dialogue || '',
      titleOverlay: idx === 0 ? (campaignResult.hooks?.[0] || '').slice(0, 38) : idx === campaignResult.shots.length - 1 ? campaignResult.ctaLine.slice(0, 38) : '',
      titlePosition: idx === 0 || idx === campaignResult.shots.length - 1 ? 'lower_third' : 'none',
      visualPrompt: `${s.imagePrompt || ''}\n\n[Motion Prompt]: ${s.videoPrompt || ''}`.trim(),
      grade: { lut: lutKey, ...baseGrade },
    }));

    const newSubs: SubtitleCue[] = [];
    let cursor = 0;
    newClips.forEach((c) => {
      if (c.dialogue.trim()) {
        newSubs.push({
          id: `sub-mkt-${c.id}`,
          startTimeSec: Number((cursor + 0.15).toFixed(2)),
          endTimeSec: Number((cursor + Math.max(1.2, c.durationSec - 0.15)).toFixed(2)),
          text: c.dialogue.trim(),
        });
      }
      cursor += c.durationSec;
    });

    const newAudioClips: AudioTrackClip[] = [];
    if (withVoiceover) {
      setVoLoading(true);
      try {
        const cloned = loadClonedVoices();
        const chosenVoice = findKhmerVoiceById(selectedMktVoiceId, cloned) ?? KHMER_STAR_VOICES[3];
        let timeCursor = 0;
        for (let i = 0; i < newClips.length; i++) {
          const c = newClips[i];
          if (c.dialogue.trim()) {
            const resp = await fetch('/api/audio/tts', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                mode: 'single',
                text: c.dialogue.trim(),
                voiceName: chosenVoice.baseVoice,
                useVoiceDesign: true,
                style: chosenVoice.stylePrompt,
              }),
            });
            const data = await resp.json();
            if (resp.ok && data.audioDataUrl) {
              const shaped = await shapeVoiceAudioDataUrl(
                data.audioDataUrl,
                chosenVoice.pitchSemitones,
                chosenVoice.speakingRate
              );
              const wavRes = await fetch(shaped.audioDataUrl);
              const wavBlob = await wavRes.blob();
              const audioIdb = await saveBlobToMediaStore(wavBlob);
              newAudioClips.push({
                id: `vo-mkt-${Date.now()}-${i}`,
                track: 'A1',
                title: `VO · ${c.title.slice(0, 20)}`,
                sourceType: 'tts',
                audioUrl: audioIdb,
                startTimeSec: Number((timeCursor + 0.1).toFixed(2)),
                durationSec: Math.max(1.6, Math.min(c.durationSec - 0.15, shaped.durationSec)),
                volume: 0.95,
              });
            }
          }
          timeCursor += c.durationSec;
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Voiceover synthesis failed');
      } finally {
        setVoLoading(false);
      }
    }

    await syncBrandOverlayToProject();
    onChangeAspectRatio(targetAspect);
    onApplyBreakdown(
      campaignResult.campaignTitle || productName || 'Marketing Campaign',
      newClips,
      newSubs,
      campaignResult.brandCastingBible,
      newAudioClips
    );
  };

  const isVisualCanvasTool =
    activeTool === 'listing_images' ||
    activeTool === 'product_shoot' ||
    activeTool === 'product_swap';

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[#0B0C0E] p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/8 pb-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-zinc-100">
              {isKm ? 'ស្ទូឌីយោទីផ្សារ និងផលិតផល (Marketing Assets)' : 'Marketing Assets Studio'}
            </h1>
            <p className="text-sm text-zinc-400 mt-1">
              {isKm
                ? 'រៀបចំរូបភាពដាក់លក់ រឿងខ្លីផ្សាយពាណិជ្ជកម្ម ផ្លាស់ប្ដូរផលិតផល បំប្លែងទំហំរូបភាព និងស៊ុមវីដេអូសម្រាប់បណ្ដាញសង្គម។'
                : 'Build marketplace product visuals, short drama ads, viral video recreations, multi-ratio image exports, and reframed social cuts.'}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-zinc-400 font-mono tabular-nums">
            <span>{TOOL_CATALOG.length} Tools</span>
            <span aria-hidden="true">·</span>
            <span>{selectedToolMeta.titleEn}</span>
          </div>
        </div>

        {/* 9-Tool Marketing Assets Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-2.5">
          {TOOL_CATALOG.map((tool) => {
            const Icon = tool.icon;
            const isSelected = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => {
                  setActiveTool(tool.id);
                  setError(null);
                  setStatusMessage(null);
                }}
                className={`group text-left rounded-xl p-3 border transition-all flex flex-col justify-between min-h-[104px] bg-gradient-to-br ${tool.accentGradient} ${
                  isSelected
                    ? 'border-amber-400 ring-1 ring-amber-400/50 text-zinc-100'
                    : 'border-white/10 hover:border-white/25 text-zinc-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`w-7 h-7 rounded-md flex items-center justify-center border ${
                      isSelected
                        ? 'bg-amber-400 text-zinc-950 border-amber-300'
                        : 'bg-black/30 text-zinc-300 border-white/10'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className="mt-2.5">
                  <div className="text-xs font-semibold text-zinc-100 truncate">
                    {isKm ? tool.titleKm : tool.titleEn}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5 line-clamp-2 leading-snug">
                    {isKm ? tool.subtitleKm : tool.subtitleEn}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-rose-950/50 border border-rose-500/30 text-sm text-rose-200">
            {error}
          </div>
        )}
        {statusMessage && (
          <div className="p-3.5 rounded-lg bg-emerald-950/40 border border-emerald-500/30 text-sm text-emerald-200 flex items-center justify-between gap-4">
            <span>{statusMessage}</span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-xs text-emerald-300 hover:underline whitespace-nowrap shrink-0"
            >
              {isKm ? 'បិទ' : 'Dismiss'}
            </button>
          </div>
        )}

        {/* Hidden file inputs */}
        <input
          ref={productFileInputRef}
          type="file"
          accept="image/*"
          onChange={handleUploadProductImage}
          className="hidden"
        />
        <input
          ref={logoFileInputRef}
          type="file"
          accept="image/*"
          onChange={handleUploadBrandLogo}
          className="hidden"
        />
        <input
          ref={sceneFileInputRef}
          type="file"
          accept="image/*"
          onChange={handleUploadSwapScene}
          className="hidden"
        />
        <input
          ref={videoFileInputRef}
          type="file"
          accept="video/*"
          onChange={handleUploadReframeVideo}
          className="hidden"
        />

        {/* Main 2-Column Studio Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6 items-start">
          {/* LEFT COLUMN: Controls & Inputs */}
          <div className="rounded-xl border border-white/10 bg-[#12141A] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/8 pb-3">
              <h2 className="text-sm font-semibold text-zinc-100">
                {isKm ? selectedToolMeta.titleKm : selectedToolMeta.titleEn}
              </h2>
              <span className="text-[11px] text-zinc-400">
                {selectedToolMeta.titleEn}
              </span>
            </div>

            {/* Upgraded 3D Transparent Brand Logo Studio */}
            <div className="p-3 rounded-lg bg-[#0D0F14] border border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-14 h-10 rounded border border-white/15 bg-[radial-gradient(#2c313d_1px,transparent_1px)] [background-size:7px_7px] bg-[#161920] flex items-center justify-center p-1 shrink-0 overflow-hidden">
                    {processedLogoDataUrl || brandLogoUrl ? (
                      <img
                        src={processedLogoDataUrl || brandLogoUrl}
                        alt="3D Transparent Logo"
                        className="max-w-full max-h-full object-contain"
                      />
                    ) : (
                      <ImageIcon className="w-4 h-4 text-zinc-600" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-100 truncate">
                      {isKm ? 'ឡូហ្គោ 3D កាត់ផ្ទៃក្រោយ' : '3D Logo Cutout Studio'}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <button
                        type="button"
                        onClick={() => logoFileInputRef.current?.click()}
                        className="px-2 py-0.5 rounded text-[10px] font-medium bg-white/5 border border-white/10 text-amber-300 hover:border-amber-400/40 whitespace-nowrap"
                      >
                        {isKm ? '+ ផ្ទុកឡូហ្គោ' : '+ Upload Logo'}
                      </button>
                      {brandLogoUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setBrandLogoUrl('');
                            setShowBrandLogo(false);
                          }}
                          className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-white/5 border border-white/10 text-zinc-400 hover:text-rose-300 whitespace-nowrap"
                        >
                          {isKm ? 'លុប' : 'Clear'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowBrandLogo((v) => !v)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium border whitespace-nowrap transition-colors ${
                      showBrandLogo
                        ? 'bg-amber-400/15 border-amber-400/40 text-amber-200'
                        : 'bg-white/5 border-white/10 text-zinc-400'
                    }`}
                  >
                    {showBrandLogo ? (isKm ? 'បង្ហាញ' : 'On') : isKm ? 'បិទ' : 'Off'}
                  </button>
                  {processedLogoDataUrl && (
                    <button
                      type="button"
                      onClick={handleDownloadProcessedLogoPng}
                      className="text-[10px] text-emerald-300 hover:text-emerald-200 inline-flex items-center gap-1 whitespace-nowrap"
                      title={isKm ? 'ទាញយកឡូហ្គោ 3D គ្មានផ្ទៃក្រោយ' : 'Download Transparent 3D Logo PNG'}
                    >
                      <Download className="w-3 h-3" />
                      {isKm ? 'PNG ថ្លា' : 'Cutout PNG'}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/8">
                <div className="space-y-1">
                  <label className="text-[10px] text-zinc-400">
                    {isKm ? 'កាត់ផ្ទៃខាងក្រោយ' : 'BG Cutout'}
                  </label>
                  <select
                    value={logoBgMode}
                    onChange={(e) => setLogoBgMode(e.target.value as LogoBgRemovalMode)}
                    className="w-full bg-[#14171E] border border-white/10 rounded px-2 py-1 text-[11px] text-zinc-100 focus:outline-none focus:border-amber-400"
                  >
                    <option value="flood_auto">{isKm ? 'កាត់ផ្ទៃស្វ័យប្រវត្តិ (Auto)' : 'Auto Flood Cutout'}</option>
                    <option value="dark_key">{isKm ? 'កាត់ផ្ទៃខ្មៅ (Dark Key)' : 'Remove Dark BG'}</option>
                    <option value="light_key">{isKm ? 'កាត់ផ្ទៃស (Light Key)' : 'Remove White BG'}</option>
                    <option value="none">{isKm ? 'រក្សាផ្ទៃដើម (None)' : 'Keep Original BG'}</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-zinc-400">
                    {isKm ? 'ទីតាំងដាក់ឡូហ្គោ' : 'Corner Position'}
                  </label>
                  <select
                    value={logoPosition}
                    onChange={(e) => setLogoPosition(e.target.value as LogoCornerPosition)}
                    className="w-full bg-[#14171E] border border-white/10 rounded px-2 py-1 text-[11px] text-zinc-100 focus:outline-none focus:border-amber-400"
                  >
                    <option value="top_right">{isKm ? 'ស្ដាំ - លើ' : 'Top Right'}</option>
                    <option value="top_left">{isKm ? 'ឆ្វេង - លើ' : 'Top Left'}</option>
                    <option value="bottom_right">{isKm ? 'ស្ដាំ - ក្រោម' : 'Bottom Right'}</option>
                    <option value="bottom_left">{isKm ? 'ឆ្វេង - ក្រោម' : 'Bottom Left'}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 items-center">
                <label className="text-[10px] text-zinc-400 space-y-1">
                  <span className="flex justify-between tabular-nums">
                    <span>{isKm ? 'កម្រិតកាត់' : 'Cutout'}</span>
                    <span>{logoBgThreshold}</span>
                  </span>
                  <input
                    type="range"
                    min={12}
                    max={95}
                    value={logoBgThreshold}
                    onChange={(e) => setLogoBgThreshold(Number(e.target.value))}
                    className="w-full accent-amber-400"
                  />
                </label>
                <label className="text-[10px] text-zinc-400 space-y-1">
                  <span className="flex justify-between tabular-nums">
                    <span>{isKm ? 'ជម្រៅ 3D' : '3D Depth'}</span>
                    <span>{logoEnable3D ? `${logoDepth3D}px` : 'Off'}</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={12}
                    value={logoEnable3D ? logoDepth3D : 0}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setLogoEnable3D(v > 0);
                      setLogoDepth3D(v);
                    }}
                    className="w-full accent-amber-400"
                  />
                </label>
                <label className="text-[10px] text-zinc-400 space-y-1">
                  <span className="flex justify-between tabular-nums">
                    <span>{isKm ? 'ទំហំ' : 'Size'}</span>
                    <span>{logoSizePct}%</span>
                  </span>
                  <input
                    type="range"
                    min={12}
                    max={40}
                    value={logoSizePct}
                    onChange={(e) => setLogoSizePct(Number(e.target.value))}
                    className="w-full accent-amber-400"
                  />
                </label>
              </div>

              {onUpdateBrandOverlay && (
                <button
                  type="button"
                  onClick={syncBrandOverlayToProject}
                  className="w-full py-1.5 px-3 rounded-md bg-white/6 hover:bg-amber-400 hover:text-zinc-950 border border-white/10 text-zinc-200 text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-3 h-3 text-amber-400" />
                  {isKm ? 'ដាក់ឡូហ្គោ 3D នេះលើវីដេអូ Timeline' : 'Apply 3D Logo to Timeline & Export'}
                </button>
              )}
            </div>

            {/* Product Image Picker (all tools except reframe_video) */}
            {activeTool !== 'reframe_video' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-zinc-300">
                    {isKm ? 'រូបភាពផលិតផល / គំរូ' : 'Product / Source Image'}
                  </label>
                  <button
                    type="button"
                    onClick={() => productFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 text-xs text-amber-300 hover:text-amber-200 whitespace-nowrap shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {isKm ? 'ផ្ទុករូបភាព' : 'Upload Image'}
                  </button>
                </div>
                <div className="flex items-center gap-3 p-2 rounded-lg bg-[#0D0F14] border border-white/8">
                  {productImgUrl ? (
                    <img
                      src={productImgUrl}
                      alt={productName || 'Product'}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 rounded-md object-cover border border-white/10 shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-md border border-dashed border-white/15 bg-[#151820] flex items-center justify-center shrink-0">
                      <Upload className="w-4 h-4 text-zinc-500" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-xs text-zinc-200 truncate">
                      {productImgBase64
                        ? isKm
                          ? 'រូបភាពផ្ទាល់ខ្លួន (AI នឹងវិភាគរូបនេះ)'
                          : 'Custom image uploaded (AI vision ready)'
                        : isKm
                          ? 'មិនទាន់មានរូបភាពទេ — សូមផ្ទុកឡើង'
                          : 'No image yet — upload your photo'}
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {isKm ? 'គាំទ្រ PNG, JPG, WebP' : 'Supports PNG, JPG, WebP'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Tool-specific controls */}
            {activeTool !== 'image_resizer' && activeTool !== 'reframe_video' && (
              <>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-300">
                    {isKm ? 'ឈ្មោះផលិតផល ឬម៉ាកយីហោ' : 'Product / Brand Name'}
                  </label>
                  <input
                    type="text"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder={isKm ? 'ឧ. កាហ្វេ Angkor Brew, សាប៊ូលាងមុខ...' : 'e.g. Angkor Brew Cold Coffee'}
                    className="w-full bg-[#0D0F14] border border-white/12 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-300">
                      {isKm ? 'តម្លៃ / ប្រូម៉ូសិន' : 'Offer / Price'}
                    </label>
                    <input
                      type="text"
                      value={offerOrPrice}
                      onChange={(e) => setOfferOrPrice(e.target.value)}
                      placeholder="$19.90 · -20%"
                      className="w-full bg-[#0D0F14] border border-white/12 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-300">
                      {isKm ? 'សមាមាត្រស៊ុម' : 'Aspect Ratio'}
                    </label>
                    <select
                      value={targetAspect}
                      onChange={(e) => setTargetAspect(e.target.value as AspectRatioMode)}
                      className="w-full bg-[#0D0F14] border border-white/12 rounded-lg px-2.5 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
                    >
                      <option value="9:16">9:16 · TikTok / Reels</option>
                      <option value="4:5">4:5 · Feed Portrait</option>
                      <option value="1:1">1:1 · Square Card</option>
                      <option value="4:3">4:3 · Classic Frame</option>
                      <option value="16:9">16:9 · YouTube / Web</option>
                      <option value="21:9">21:9 · UltraWide</option>
                      <option value="2.39:1">2.39:1 · Cinema Ad</option>
                    </select>
                  </div>
                </div>
              </>
            )}

            {/* Unified Studio Aspect Ratio Switcher for Visual Canvas Tools */}
            {(activeTool === 'listing_images' ||
              activeTool === 'product_shoot' ||
              activeTool === 'product_swap') && (
              <div className="space-y-1.5 pt-2 border-t border-white/8">
                <div className="flex items-center justify-between">
                  <label className="text-xs text-zinc-300">
                    {isKm ? 'សមាមាត្រស៊ុមរូបភាព (៧ ខ្នាត)' : 'Canvas Aspect Ratio (7 Ratios)'}
                  </label>
                  <span className="text-[11px] font-mono text-amber-300 tabular-nums">
                    {(() => {
                      const d = getExportResolutionDimensions(studioAspect, '1080p');
                      return `${d.w}×${d.h}`;
                    })()}
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {STUDIO_ASPECT_RATIOS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setStudioAspect(r)}
                      className={`py-1.5 text-[10px] font-mono rounded border transition-colors ${
                        studioAspect === r
                          ? 'bg-amber-400 text-zinc-950 border-amber-300 font-semibold'
                          : 'bg-[#0D0F14] border-white/10 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Listing Images controls */}
            {activeTool === 'listing_images' && (
              <div className="space-y-3 pt-1 border-t border-white/8">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-zinc-400">{isKm ? 'បង្ហាញតម្លៃ និងចំណងជើងលើរូប' : 'Price & Headline Overlay'}</label>
                  <button
                    type="button"
                    onClick={() => setShowPriceBadge((v) => !v)}
                    className={`py-1.5 px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                      showPriceBadge
                        ? 'bg-amber-400/15 border-amber-400/40 text-amber-200'
                        : 'bg-[#0D0F14] border-white/10 text-zinc-400'
                    }`}
                  >
                    {showPriceBadge ? (isKm ? 'កំពុងបង្ហាញ' : 'Badge On') : (isKm ? 'លាក់អក្សរ' : 'Clean Only')}
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-400">
                    {isKm ? 'ផ្ទៃខាងក្រោយស្ទូឌីយោ' : 'Listing Backdrop'}
                  </label>
                  <select
                    value={backdropStyle}
                    onChange={(e) => setBackdropStyle(e.target.value as BackdropStyleId)}
                    className="w-full bg-[#0D0F14] border border-white/12 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
                  >
                    {Object.entries(BACKDROP_STYLES).map(([id, cfg]) => (
                      <option key={id} value={id}>
                        {isKm ? cfg.labelKm : cfg.labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="text-[11px] text-zinc-400 space-y-1">
                    <span className="flex justify-between tabular-nums">
                      <span>{isKm ? 'ទំហំផលិតផល' : 'Product Scale'}</span>
                      <span>{productScale}%</span>
                    </span>
                    <input
                      type="range"
                      min={35}
                      max={85}
                      value={productScale}
                      onChange={(e) => setProductScale(Number(e.target.value))}
                      className="w-full accent-amber-400"
                    />
                  </label>
                  <label className="text-[11px] text-zinc-400 space-y-1">
                    <span className="flex justify-between tabular-nums">
                      <span>{isKm ? 'ស្រមោល' : 'Shadow'}</span>
                      <span>{shadowDepth}%</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={shadowDepth}
                      onChange={(e) => setShadowDepth(Number(e.target.value))}
                      className="w-full accent-amber-400"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* Product Shoot controls */}
            {activeTool === 'product_shoot' && (
              <div className="space-y-3 pt-1 border-t border-white/8">
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-300">
                    {isKm ? 'ប្រព័ន្ធពន្លឺស្ទូឌីយោ' : 'Studio Lighting Setup'}
                  </label>
                  <select
                    value={lightingStyle}
                    onChange={(e) => setLightingStyle(e.target.value as LightingStyleId)}
                    className="w-full bg-[#0D0F14] border border-white/12 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
                  >
                    {Object.entries(LIGHTING_PRESETS).map(([id, cfg]) => (
                      <option key={id} value={id}>
                        {isKm ? cfg.labelKm : cfg.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-[11px] text-zinc-400 space-y-1">
                    <span className="flex justify-between tabular-nums">
                      <span>{isKm ? 'មាត្រដ្ឋាន' : 'Scale'}</span>
                      <span>{productScale}%</span>
                    </span>
                    <input
                      type="range"
                      min={35}
                      max={85}
                      value={productScale}
                      onChange={(e) => setProductScale(Number(e.target.value))}
                      className="w-full accent-amber-400"
                    />
                  </label>
                  <label className="text-[11px] text-zinc-400 space-y-1">
                    <span className="flex justify-between tabular-nums">
                      <span>{isKm ? 'ស្រមោលពន្លឺ' : 'Shadow'}</span>
                      <span>{shadowDepth}%</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={shadowDepth}
                      onChange={(e) => setShadowDepth(Number(e.target.value))}
                      className="w-full accent-amber-400"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* Product Swap controls */}
            {activeTool === 'product_swap' && (
              <div className="space-y-3 pt-1 border-t border-white/8">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-zinc-300">
                    {isKm ? 'ឈុតឆាកផ្ទៃក្រោយ (Scene)' : 'Target Scene Background'}
                  </label>
                  <button
                    type="button"
                    onClick={() => sceneFileInputRef.current?.click()}
                    className="text-xs text-amber-300 hover:text-amber-200 whitespace-nowrap shrink-0"
                  >
                    {isKm ? '+ ផ្ទុកឈុតឆាក' : '+ Upload Scene'}
                  </button>
                </div>
                {swapSceneUrl ? (
                  <div className="relative h-20 rounded-md overflow-hidden border border-white/10">
                    <img src={swapSceneUrl} alt="Scene background" className="w-full h-full object-cover" />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => sceneFileInputRef.current?.click()}
                    className="w-full h-14 rounded-md border border-dashed border-white/15 bg-[#0D0F14] hover:border-amber-400/50 text-[11px] text-zinc-400 hover:text-zinc-200 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isKm ? 'ផ្ទុកឈុតឆាកផ្ទៃក្រោយផ្ទាល់ខ្លួន' : 'Upload background scene'}</span>
                  </button>
                )}
                <div className="grid grid-cols-3 gap-2">
                  <label className="text-[11px] text-zinc-400 space-y-1">
                    <span className="flex justify-between tabular-nums">
                      <span>X</span>
                      <span>{swapPosX}%</span>
                    </span>
                    <input
                      type="range"
                      min={15}
                      max={85}
                      value={swapPosX}
                      onChange={(e) => setSwapPosX(Number(e.target.value))}
                      className="w-full accent-amber-400"
                    />
                  </label>
                  <label className="text-[11px] text-zinc-400 space-y-1">
                    <span className="flex justify-between tabular-nums">
                      <span>Y</span>
                      <span>{swapPosY}%</span>
                    </span>
                    <input
                      type="range"
                      min={20}
                      max={85}
                      value={swapPosY}
                      onChange={(e) => setSwapPosY(Number(e.target.value))}
                      className="w-full accent-amber-400"
                    />
                  </label>
                  <label className="text-[11px] text-zinc-400 space-y-1">
                    <span className="flex justify-between tabular-nums">
                      <span>{isKm ? 'ទំហំ' : 'Size'}</span>
                      <span>{productScale}%</span>
                    </span>
                    <input
                      type="range"
                      min={25}
                      max={85}
                      value={productScale}
                      onChange={(e) => setProductScale(Number(e.target.value))}
                      className="w-full accent-amber-400"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* Campaign & Narrative Controls */}
            {(activeTool === 'short_drama_ad' ||
              activeTool === 'video_recreator' ||
              activeTool === 'product_ads' ||
              activeTool === 'meta_reels_ads' ||
              activeTool === 'product_swap' ||
              activeTool === 'product_shoot' ||
              activeTool === 'listing_images') && (
              <div className="space-y-3 pt-1 border-t border-white/8">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs text-zinc-400">
                      {isKm ? 'អតិថិជនគោលដៅ' : 'Target Audience'}
                    </label>
                    <input
                      type="text"
                      value={targetAudience}
                      onChange={(e) => setTargetAudience(e.target.value)}
                      placeholder={isKm ? 'ឧ. អតិថិជនអនឡាញ យុវវ័យ...' : 'e.g. Young professionals, online shoppers'}
                      className="w-full bg-[#0D0F14] border border-white/12 rounded-lg px-2.5 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-zinc-400">
                      {isKm ? 'វេទិកាបណ្ដាញសង្គម' : 'Platform'}
                    </label>
                    <select
                      value={platform}
                      onChange={(e) => setPlatform(e.target.value)}
                      className="w-full bg-[#0D0F14] border border-white/12 rounded-lg px-2.5 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
                    >
                      <option value="TikTok / Facebook Reels">TikTok / FB Reels</option>
                      <option value="Meta Reels / Instagram Ads">Meta Reels / IG Ads</option>
                      <option value="YouTube Shorts">YouTube Shorts</option>
                      <option value="Shopee / Marketplace">Marketplace / Store</option>
                      <option value="Cinema Commercial">Cinema Commercial</option>
                    </select>
                  </div>
                </div>

                {(activeTool === 'short_drama_ad' ||
                  activeTool === 'video_recreator' ||
                  activeTool === 'product_ads' ||
                  activeTool === 'meta_reels_ads') && (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs text-zinc-400">
                        {isKm ? 'អារម្មណ៍សាច់រឿង' : 'Campaign Tone'}
                      </label>
                      <input
                        type="text"
                        value={tone}
                        onChange={(e) => setTone(e.target.value)}
                        placeholder={isKm ? 'ឧ. កក់ក្ដៅ ប្រណិត ទាក់ទាញ...' : 'e.g. Bold, Luxury, Warm'}
                        className="w-full bg-[#0D0F14] border border-white/12 rounded-lg px-2.5 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-zinc-400 tabular-nums">
                        {isKm ? 'រយៈពេលសរុប' : 'Target Duration'} ({durationSec}s)
                      </label>
                      <input
                        type="range"
                        min={12}
                        max={40}
                        step={2}
                        value={durationSec}
                        onChange={(e) => setDurationSec(Number(e.target.value))}
                        className="w-full accent-amber-400 mt-2"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-xs text-zinc-400">
                    {activeTool === 'video_recreator'
                      ? isKm
                        ? 'ពណ៌នាវីដេអូគំរូដែលចង់បង្កើតឡើងវិញ'
                        : 'Reference Viral Video Concept / Beats'
                      : isKm
                        ? 'ចំណុចពិសេស ឬសាច់រឿងបន្ថែម'
                        : 'Extra Creative Notes / Story Hook'}
                  </label>
                  <textarea
                    rows={3}
                    value={sourceDescription}
                    onChange={(e) => setSourceDescription(e.target.value)}
                    placeholder={
                      activeTool === 'video_recreator'
                        ? isKm
                          ? 'ឧ. វីដេអូបើកឆាកដោយបង្ហាញបញ្ហាការងារហត់នឿយ រួចប្ដូរមកការផឹកកាហ្វេត្រជាក់ភ្លាមៗ...'
                          : 'e.g. Starts with a frustrated commuter in Phnom Penh traffic, then cuts to crisp chilled bottle condensation...'
                        : isKm
                          ? 'បញ្ជាក់ចំណុចលេចធ្លោរបស់ផលិតផល ឬតួអង្គដែលចង់បង្ហាញ...'
                          : 'Key product benefits, setting, or desired look...'
                    }
                    className="w-full bg-[#0D0F14] border border-white/12 rounded-lg p-2.5 text-xs text-zinc-100 focus:outline-none focus:border-amber-400 resize-none"
                  />
                </div>

                {/* AI Engine Switcher (Smart Auto / Meta AI Llama 4 / Gemini 4) */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>{isKm ? 'ម៉ាស៊ីន AI' : 'AI Reasoning Engine'}</span>
                    {lastModelUsed && <span className="font-mono text-zinc-500">{lastModelUsed}</span>}
                  </div>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0D0F14] border border-white/10">
                    {(
                      [
                        { id: 'auto', labelKm: 'ស្វ័យប្រវត្តិ', labelEn: 'Smart Auto' },
                        { id: 'meta_llama', labelKm: 'Meta Llama 4', labelEn: 'Meta Llama 4' },
                        { id: 'gemini', labelKm: 'Gemini 4', labelEn: 'Gemini 4' },
                      ] as const
                    ).map((eng) => (
                      <button
                        key={eng.id}
                        type="button"
                        onClick={() => handleSelectAiEngine(eng.id)}
                        className={`py-1.5 px-2 text-[11px] rounded-md transition-colors whitespace-nowrap ${
                          activeAiEngine === eng.id
                            ? 'bg-amber-400 text-zinc-950 font-semibold'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {isKm ? eng.labelKm : eng.labelEn}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGenerateMarketingAI}
                  className="w-full py-2.5 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                  {loading
                    ? isKm
                      ? 'កំពុងបង្កើតខ្លឹមសារទីផ្សារ...'
                      : 'Generating Marketing Kit...'
                    : activeTool === 'meta_reels_ads'
                      ? isKm
                        ? 'បង្កើតឈុត Meta Reels & FB Ads ដោយ AI'
                        : 'Generate Meta Reels & FB Ads Kit'
                      : isKm
                        ? 'បង្កើតខ្លឹមសារ និងប្លង់ទីផ្សារ AI'
                        : 'Generate AI Marketing Kit'}
                </button>
              </div>
            )}

            {/* Image Resizer Left Controls */}
            {activeTool === 'image_resizer' && (
              <div className="space-y-3.5 pt-1 border-t border-white/8">
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-300">
                    {isKm ? 'របៀបតម្រឹមរូបភាព (Fit Mode)' : 'Resize Fit Mode'}
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-[#0D0F14] rounded-lg border border-white/10">
                    {(
                      [
                        { id: 'cover', km: 'ពេញស៊ុម', en: 'Cover' },
                        { id: 'contain_blur', km: 'ព្រាលគែម', en: 'Blur Fit' },
                        { id: 'contain_white', km: 'ផ្ទៃសស្អាត', en: 'White Pad' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setResizerFit(m.id)}
                        className={`py-1.5 text-[11px] rounded-md transition-colors whitespace-nowrap ${
                          resizerFit === m.id
                            ? 'bg-amber-400 text-zinc-950 font-semibold'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {isKm ? m.km : m.en}
                      </button>
                    ))}
                  </div>
                </div>

                {resizerFit === 'cover' && (
                  <div className="grid grid-cols-2 gap-3">
                    <label className="text-[11px] text-zinc-400 space-y-1">
                      <span className="flex justify-between tabular-nums">
                        <span>{isKm ? 'ចំណុចផ្ដោត X' : 'Focal X'}</span>
                        <span>{resizerFocusX}%</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={resizerFocusX}
                        onChange={(e) => setResizerFocusX(Number(e.target.value))}
                        className="w-full accent-amber-400"
                      />
                    </label>
                    <label className="text-[11px] text-zinc-400 space-y-1">
                      <span className="flex justify-between tabular-nums">
                        <span>{isKm ? 'ចំណុចផ្ដោត Y' : 'Focal Y'}</span>
                        <span>{resizerFocusY}%</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={resizerFocusY}
                        onChange={(e) => setResizerFocusY(Number(e.target.value))}
                        className="w-full accent-amber-400"
                      />
                    </label>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleDownloadAllSizes}
                  className="w-full py-2.5 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  {isKm ? `ទាញយកគ្រប់ទំហំទាំង ${RESIZE_PRESETS.length} (PNG)` : `Download All ${RESIZE_PRESETS.length} PNG Sizes`}
                </button>
              </div>
            )}

            {/* Reframe Video Left Controls */}
            {activeTool === 'reframe_video' && (
              <div className="space-y-3.5 pt-1 border-t border-white/8">
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#0D0F14] rounded-lg border border-white/10">
                  <button
                    type="button"
                    onClick={() => setReframeSourceMode('timeline')}
                    className={`py-1.5 text-xs rounded-md transition-colors whitespace-nowrap ${
                      reframeSourceMode === 'timeline'
                        ? 'bg-amber-400 text-zinc-950 font-semibold'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {isKm ? 'ជ្រើសពី Timeline' : 'Timeline Shot'}
                  </button>
                  <button
                    type="button"
                    onClick={() => videoFileInputRef.current?.click()}
                    className={`py-1.5 text-xs rounded-md transition-colors whitespace-nowrap ${
                      reframeSourceMode === 'upload'
                        ? 'bg-amber-400 text-zinc-950 font-semibold'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {isKm ? '+ ផ្ទុកវីដេអូផ្ទាល់' : '+ Upload Video'}
                  </button>
                </div>

                {reframeSourceMode === 'timeline' && (
                  <div className="space-y-1">
                    <label className="text-xs text-zinc-400">
                      {isKm ? 'ឈុតក្នុងគម្រោង' : 'Active Project Clip'}
                    </label>
                    <select
                      value={activeTimelineClip?.id ?? ''}
                      onChange={(e) => setReframeClipId(e.target.value)}
                      className="w-full bg-[#0D0F14] border border-white/12 rounded-lg px-2.5 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
                    >
                      {project.clips.map((c, idx) => (
                        <option key={c.id} value={c.id}>
                          #{idx + 1} · {c.title} ({c.mediaType})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-300">
                    {isKm ? 'សមាមាត្រគោលដៅ (៧ ខ្នាត)' : 'Target Aspect Ratio (7 Ratios)'}
                  </label>
                  <div className="grid grid-cols-7 gap-1">
                    {(['9:16', '4:5', '1:1', '4:3', '16:9', '21:9', '2.39:1'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setReframeRatio(r)}
                        className={`py-1.5 text-[10px] font-mono rounded-md border transition-colors ${
                          reframeRatio === r
                            ? 'bg-amber-400 text-zinc-950 border-amber-300 font-semibold'
                            : 'bg-[#0D0F14] border-white/10 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-300">
                    {isKm ? 'របៀបបំពេញស៊ុម' : 'Frame Fill Behavior'}
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-[#0D0F14] rounded-lg border border-white/10">
                    {(
                      [
                        { id: 'cover', km: 'ពេញស៊ុម', en: 'Cover' },
                        { id: 'contain_blur', km: 'ព្រាលគែម', en: 'Blur' },
                        { id: 'contain_black', km: 'ស៊ុមខ្មៅ', en: 'Bars' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setReframeFitMode(m.id)}
                        className={`py-1.5 text-[11px] rounded-md transition-colors whitespace-nowrap ${
                          reframeFitMode === m.id
                            ? 'bg-amber-400 text-zinc-950 font-semibold'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {isKm ? m.km : m.en}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-[11px] text-zinc-400 space-y-1">
                    <span className="flex justify-between tabular-nums">
                      <span>{isKm ? 'រំកិលផ្ដេក (Pan X)' : 'Horizontal Focal Pan X'}</span>
                      <span>{reframePanX}%</span>
                    </span>
                    <input
                      type="range"
                      min={-50}
                      max={50}
                      value={reframePanX}
                      onChange={(e) => setReframePanX(Number(e.target.value))}
                      className="w-full accent-amber-400"
                    />
                  </label>
                  <label className="block text-[11px] text-zinc-400 space-y-1">
                    <span className="flex justify-between tabular-nums">
                      <span>{isKm ? 'រំកិលបញ្ឈរ (Pan Y)' : 'Vertical Focal Pan Y'}</span>
                      <span>{reframePanY}%</span>
                    </span>
                    <input
                      type="range"
                      min={-50}
                      max={50}
                      value={reframePanY}
                      onChange={(e) => setReframePanY(Number(e.target.value))}
                      className="w-full accent-amber-400"
                    />
                  </label>
                  <label className="block text-[11px] text-zinc-400 space-y-1">
                    <span className="flex justify-between tabular-nums">
                      <span>{isKm ? 'ពង្រីកស៊ុម (Zoom)' : 'Frame Zoom'}</span>
                      <span>{reframeZoom.toFixed(2)}×</span>
                    </span>
                    <input
                      type="range"
                      min={0.8}
                      max={2.2}
                      step={0.05}
                      value={reframeZoom}
                      onChange={(e) => setReframeZoom(Number(e.target.value))}
                      className="w-full accent-amber-400"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  onClick={handleApplyReframeToTimeline}
                  className="w-full py-2.5 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <ArrowRight className="w-4 h-4" />
                  {isKm ? 'អនុវត្តស៊ុមទៅ Timeline' : 'Apply Reframe to Timeline'}
                </button>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Interactive Stage / Output */}
          <div className="space-y-5 min-w-0">
            {/* Visual Studio Stage (Listing Images / Product Shoot / Product Swap) */}
            {isVisualCanvasTool && (
              <div className="rounded-xl border border-white/10 bg-[#12141A] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-100">
                      {activeTool === 'listing_images'
                        ? isKm
                          ? 'ផ្ទាំងរចនារូបភាពដាក់លក់ (Canvas Composer)'
                          : 'Marketplace Listing Image Composer'
                        : activeTool === 'product_shoot'
                          ? isKm
                            ? 'ស្ទូឌីយោពន្លឺផលិតផលនិម្មិត'
                            : 'Virtual Commercial Studio Shoot'
                          : isKm
                            ? 'ផ្ទាំងផ្លាស់ប្ដូរផលិតផលក្នុងឈុតឆាក'
                            : 'Scene Product Swap Preview'}
                    </h3>
                    <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                      {(() => {
                        const dims = getExportResolutionDimensions(studioAspect, '1080p');
                        return `${dims.w} × ${dims.h} px · ${studioAspect}`;
                      })()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadStudioCanvas}
                      className="px-3.5 py-2 rounded-lg bg-white/8 hover:bg-white/14 text-zinc-100 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {isKm ? 'ទាញយក PNG' : 'Download PNG'}
                    </button>
                    <button
                      type="button"
                      onClick={handleAddStudioCanvasToTimeline}
                      className="px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      {isKm ? 'បញ្ជូនទៅ Timeline' : 'Add to Timeline'}
                    </button>
                  </div>
                </div>

                <div className="bg-[#090A0D] rounded-lg border border-white/8 p-4 flex items-center justify-center">
                  <canvas
                    ref={studioCanvasRef}
                    className="max-h-[440px] w-auto max-w-full rounded-lg shadow-2xl object-contain"
                  />
                </div>
              </div>
            )}

            {/* Image Resizer Multi-Ratio Grid */}
            {activeTool === 'image_resizer' && (
              <div className="rounded-xl border border-white/10 bg-[#12141A] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-100">
                      {isKm ? `លទ្ធផលបំប្លែងទំហំ ${RESIZE_PRESETS.length} ខ្នាតស្វ័យប្រវត្តិ` : `Multi-Ratio Social & Cinema Outputs (${RESIZE_PRESETS.length})`}
                    </h3>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {isKm ? 'ទាញយកភ្លាមៗជា PNG ឬបញ្ជូនផ្ទាល់ទៅ Timeline' : 'Instant pixel-accurate PNG downloads or send straight to Timeline.'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                  {RESIZE_PRESETS.map((preset) => (
                    <div
                      key={preset.id}
                      className="rounded-lg border border-white/10 bg-[#0D0F14] p-3 flex flex-col justify-between gap-2.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-zinc-100">{preset.label}</span>
                        <span className="font-mono text-[10px] text-zinc-400 tabular-nums">
                          {preset.w}×{preset.h}
                        </span>
                      </div>
                      <div className="h-40 rounded bg-[#07080B] border border-white/6 flex items-center justify-center overflow-hidden p-2">
                        {resizedPreviews[preset.id] ? (
                          <img
                            src={resizedPreviews[preset.id]}
                            alt={preset.label}
                            className="max-h-full max-w-full object-contain rounded"
                          />
                        ) : (
                          <ImageIcon className="w-6 h-6 text-zinc-600" />
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-400 truncate">{preset.platform}</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDownloadResizedPreset(preset)}
                          className="px-2 py-1.5 rounded bg-white/8 hover:bg-white/14 text-zinc-200 text-[11px] font-medium inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
                        >
                          <Download className="w-3 h-3" />
                          PNG
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddResizedPresetToTimeline(preset)}
                          className="px-2 py-1.5 rounded bg-amber-400/15 hover:bg-amber-400 hover:text-zinc-950 border border-amber-400/30 text-amber-200 text-[11px] font-medium inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
                        >
                          <ArrowRight className="w-3 h-3" />
                          Timeline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Reframe Video Live Monitor */}
            {activeTool === 'reframe_video' && (
              <div className="rounded-xl border border-white/10 bg-[#12141A] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-100">
                      {isKm ? 'មើលស៊ុមបំប្លែងជាក់ស្ដែង (Social Safe-Zone)' : 'Live Reframe Monitor & Social Safe-Zone'}
                    </h3>
                    <p className="text-xs text-zinc-400 mt-0.5 font-mono tabular-nums">
                      {reframeRatio} · {reframeFitMode} · Zoom {reframeZoom.toFixed(2)}×
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={handleDownloadReframeSnapshot}
                      className="px-3 py-2 rounded-lg bg-white/8 hover:bg-white/14 text-zinc-100 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {isKm ? 'ថតរូប PNG' : 'Snapshot PNG'}
                    </button>
                    <button
                      type="button"
                      disabled={reframeExporting}
                      onClick={handleExportReframeVideo}
                      className="px-3 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
                    >
                      {reframeExporting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Film className="w-3.5 h-3.5" />
                      )}
                      {reframeExporting
                        ? `${reframeExportPct}%`
                        : isKm
                          ? 'នាំចេញវីដេអូ'
                          : 'Export Video'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReframePlaying((p) => !p)}
                      className="px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      {reframePlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      {reframePlaying ? (isKm ? 'ផ្អាក' : 'Pause') : isKm ? 'ចាក់មើល' : 'Preview Play'}
                    </button>
                  </div>
                </div>

                <video ref={reframeVideoRef} className="hidden" playsInline crossOrigin="anonymous" />

                <div className="bg-[#07080A] rounded-lg border border-white/8 p-4 flex items-center justify-center min-h-[420px]">
                  <canvas
                    ref={reframeCanvasRef}
                    className="max-h-[440px] w-auto max-w-full rounded-lg border border-white/12 shadow-2xl"
                  />
                </div>
              </div>
            )}

            {/* Meta AI Reels, Carousel & Messenger Auto-Reply Launch Panel */}
            {activeTool === 'meta_reels_ads' && metaReelsResult && (
              <div className="rounded-xl border border-sky-400/25 bg-[#12141A] p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-4">
                  <div>
                    <h3 className="text-base font-semibold text-zinc-100 flex items-center gap-2">
                      <Target className="w-4 h-4 text-sky-400" />
                      <span>{metaReelsResult.campaignName}</span>
                    </h3>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {metaReelsResult.reelsHook3s}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyText('meta-primary', metaReelsResult.metaPrimaryText)}
                    className="px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-200 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    {copiedKey === 'meta-primary' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {isKm ? 'ចម្លងផុស FB / IG Reels' : 'Copy FB / IG Reels Post'}
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-lg bg-[#0D0F14] border border-white/8 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-sky-300">
                        {isKm ? 'ខ្លឹមសារផុស Facebook & Instagram Reels' : 'Meta Primary Post Text'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyText('meta-copy-2', metaReelsResult.metaPrimaryText)}
                        className="text-xs text-zinc-400 hover:text-sky-300 inline-flex items-center gap-1"
                      >
                        {copiedKey === 'meta-copy-2' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        {isKm ? 'ចម្លង' : 'Copy'}
                      </button>
                    </div>
                    <p className="text-xs text-zinc-200 whitespace-pre-wrap leading-relaxed">
                      {metaReelsResult.metaPrimaryText}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-lg bg-[#0D0F14] border border-white/8 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-emerald-300 inline-flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5" />
                        {isKm ? 'សារឆ្លើយឆាត Messenger / Telegram ស្វ័យប្រវត្តិ' : 'Messenger & Telegram Auto-Reply'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyText('meta-dm', metaReelsResult.messengerAutoReply)}
                        className="text-xs text-zinc-400 hover:text-emerald-300 inline-flex items-center gap-1"
                      >
                        {copiedKey === 'meta-dm' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        {isKm ? 'ចម្លង' : 'Copy'}
                      </button>
                    </div>
                    <p className="text-xs text-zinc-300 whitespace-pre-wrap leading-relaxed">
                      {metaReelsResult.messengerAutoReply}
                    </p>
                    <div className="pt-2 border-t border-white/8 text-[11px] text-zinc-400 space-y-1">
                      <div>
                        <span className="text-zinc-200 font-medium">
                          {isKm ? 'គោលដៅអតិថិជន (Meta Targeting): ' : 'Audience Targeting: '}
                        </span>
                        {metaReelsResult.audienceTargeting.locations} · {metaReelsResult.audienceTargeting.ageRange}
                      </div>
                      <div className="text-zinc-400">
                        {(metaReelsResult.audienceTargeting.interests || []).join(' · ')}
                      </div>
                      <div className="text-amber-300/90 pt-0.5">
                        {metaReelsResult.budgetStrategy}
                      </div>
                    </div>
                  </div>
                </div>

                {Array.isArray(metaReelsResult.igCarouselSlides) && metaReelsResult.igCarouselSlides.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-zinc-200">
                      {isKm ? 'សន្លឹករូបភាព Carousel ៤ ផ្ទាំង (FB / IG)' : '4-Card Facebook & Instagram Carousel'}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                      {metaReelsResult.igCarouselSlides.map((slide, sIdx) => (
                        <div
                          key={sIdx}
                          className="p-3 rounded-lg bg-[#0D0F14] border border-white/8 space-y-1.5"
                        >
                          <div className="text-xs font-semibold text-amber-300">{slide.headline}</div>
                          <div className="text-[11px] text-zinc-300 leading-relaxed">{slide.body}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* AI Marketing Output Panel (Copy, Hooks, Bullets, Shots & Timeline Load) */}
            {campaignResult ? (
              <div className="rounded-xl border border-white/10 bg-[#12141A] p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-4">
                  <div>
                    <h3 className="text-base font-semibold text-zinc-100">
                      {campaignResult.campaignTitle || campaignResult.listingHeadline}
                    </h3>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {campaignResult.ctaLine} · LUT {campaignResult.suggestedLut}
                    </p>
                  </div>
                  {Array.isArray(campaignResult.shots) && campaignResult.shots.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={selectedMktVoiceId}
                        onChange={(e) => setSelectedMktVoiceId(e.target.value)}
                        className="bg-[#0D0F14] border border-white/12 rounded-lg px-2.5 py-2 text-xs text-zinc-200 max-w-[200px]"
                        title={isKm ? 'ជ្រើសសំឡេងតារាខ្មែរ ឬ Clone' : 'Choose Khmer Star / Cloned Voice'}
                      >
                        {loadClonedVoices().map((cv) => (
                          <option key={cv.id} value={cv.id}>
                            ★ {isKm ? cv.nameKm : cv.nameEn}
                          </option>
                        ))}
                        {KHMER_STAR_VOICES.map((v) => (
                          <option key={v.id} value={v.id}>
                            {isKm ? v.nameKm : v.nameEn}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={voLoading}
                        onClick={() => handleLoadCampaignToTimeline(false)}
                        className="px-3.5 py-2 rounded-lg bg-white/8 hover:bg-white/14 text-zinc-100 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                        {isKm ? 'បញ្ជូនទៅ Timeline' : 'Send to Timeline'}
                      </button>
                      <button
                        type="button"
                        disabled={voLoading}
                        onClick={() => handleLoadCampaignToTimeline(true)}
                        className="px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        {voLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Volume2 className="w-3.5 h-3.5" />}
                        {isKm ? 'បញ្ជូន + សំឡេង AI' : 'Load + AI Voiceover'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Hooks & Listing Bullets */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {Array.isArray(campaignResult.hooks) && campaignResult.hooks.length > 0 && (
                    <div className="p-3.5 rounded-lg bg-[#0D0F14] border border-white/8 space-y-2">
                      <div className="text-xs font-semibold text-amber-300">
                        {isKm ? 'ប្រយោគទាក់ទាញ ៣ វិនាទីដំបូង (A/B Hooks)' : 'Scroll-Stopping A/B Hooks'}
                      </div>
                      <ul className="space-y-1.5 text-xs text-zinc-200">
                        {campaignResult.hooks.map((h, i) => (
                          <li key={i} className="flex items-start justify-between gap-2">
                            <span>
                              <span className="font-mono text-zinc-500 mr-1.5">0{i + 1}.</span>
                              {h}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyText(`hook-${i}`, h)}
                              className="text-zinc-500 hover:text-amber-300 shrink-0"
                              title="Copy"
                            >
                              {copiedKey === `hook-${i}` ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {Array.isArray(campaignResult.listingBullets) && campaignResult.listingBullets.length > 0 && (
                    <div className="p-3.5 rounded-lg bg-[#0D0F14] border border-white/8 space-y-2">
                      <div className="text-xs font-semibold text-zinc-200">
                        {isKm ? 'ចំណុចខ្លាំងសម្រាប់ដាក់លក់' : 'Marketplace Selling Bullets'}
                      </div>
                      <ul className="space-y-1 text-xs text-zinc-300 list-disc pl-4">
                        {campaignResult.listingBullets.map((b, i) => (
                          <li key={i}>{b}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Ad Copy KM / EN + Studio Prompt */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-lg bg-[#0D0F14] border border-white/8 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-200">
                        {isKm ? 'អត្ថបទផ្សព្វផ្សាយ (ខ្មែរ)' : 'Khmer Social Ad Copy'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyText('copy-km', `${campaignResult.adCopyKm}\n${(campaignResult.hashtags || []).join(' ')}`)}
                        className="text-xs text-zinc-400 hover:text-amber-300 inline-flex items-center gap-1"
                      >
                        {copiedKey === 'copy-km' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        {isKm ? 'ចម្លង' : 'Copy'}
                      </button>
                    </div>
                    <p className="text-xs text-zinc-300 whitespace-pre-wrap leading-relaxed">
                      {campaignResult.adCopyKm}
                    </p>
                    {Array.isArray(campaignResult.hashtags) && campaignResult.hashtags.length > 0 && (
                      <p className="text-[11px] text-amber-300/80 pt-1">
                        {campaignResult.hashtags.join(' ')}
                      </p>
                    )}
                  </div>

                  <div className="p-3.5 rounded-lg bg-[#0D0F14] border border-white/8 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-200">
                        {isKm ? 'អត្ថបទអង់គ្លេស និង Prompt ស្ទូឌីយោ' : 'English Copy & Studio Prompt'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyText('copy-prompt', campaignResult.studioPrompt || campaignResult.adCopyEn)}
                        className="text-xs text-zinc-400 hover:text-amber-300 inline-flex items-center gap-1"
                      >
                        {copiedKey === 'copy-prompt' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        {isKm ? 'ចម្លង Prompt' : 'Copy Prompt'}
                      </button>
                    </div>
                    <p className="text-xs text-zinc-300 whitespace-pre-wrap leading-relaxed">
                      {campaignResult.adCopyEn}
                    </p>
                    {campaignResult.studioPrompt && (
                      <div className="pt-2 border-t border-white/8">
                        <div className="text-[11px] text-zinc-400 mb-1">Nano Banana 2 Studio Prompt</div>
                        <p className="text-[11px] font-mono text-zinc-300 leading-relaxed">
                          {campaignResult.studioPrompt}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Shot Breakdown List */}
                {Array.isArray(campaignResult.shots) && campaignResult.shots.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="text-xs font-semibold text-zinc-200">
                      {isKm ? 'តារាងឈុតផ្សាយពាណិជ្ជកម្មតាមលំដាប់' : 'Ad Storyboard & Shot Breakdown'}
                    </div>
                    <div className="space-y-2">
                      {campaignResult.shots.map((shot, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-lg bg-[#0D0F14] border border-white/8 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-xs font-semibold text-zinc-100">
                              <span className="font-mono text-amber-300 mr-2">0{idx + 1}</span>
                              {shot.title}
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-zinc-400 font-mono tabular-nums">
                              <span>{shot.actBeat}</span>
                              <span aria-hidden="true">·</span>
                              <span>{shot.shotSize}</span>
                              <span aria-hidden="true">·</span>
                              <span>{shot.lens}</span>
                              <span aria-hidden="true">·</span>
                              <span>{shot.durationSec}s</span>
                            </div>
                          </div>
                          {shot.dialogue && (
                            <p className="text-xs text-amber-200/90">“{shot.dialogue}”</p>
                          )}
                          <div className="flex items-start justify-between gap-2 pt-1 border-t border-white/6">
                            <p className="text-[11px] font-mono text-zinc-400 line-clamp-2">
                              {shot.videoPrompt || shot.imagePrompt}
                            </p>
                            <button
                              type="button"
                              onClick={() => handleCopyText(`shot-${idx}`, shot.videoPrompt || shot.imagePrompt)}
                              className="text-zinc-500 hover:text-amber-300 shrink-0"
                            >
                              {copiedKey === `shot-${idx}` ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              !isVisualCanvasTool &&
              activeTool !== 'image_resizer' &&
              activeTool !== 'reframe_video' && (
                <div className="rounded-xl border border-dashed border-white/12 bg-[#12141A]/60 p-10 text-center space-y-3">
                  <div className="w-11 h-11 rounded-lg bg-amber-400/15 border border-amber-400/30 text-amber-300 flex items-center justify-center mx-auto">
                    <Megaphone className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-semibold text-zinc-100">
                    {isKm ? selectedToolMeta.titleKm : selectedToolMeta.titleEn}
                  </h3>
                  <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
                    {isKm
                      ? 'បំពេញឈ្មោះផលិតផល និងព័ត៌មាននៅខាងឆ្វេង រួចចុច «បង្កើតខ្លឹមសារ និងប្លង់ទីផ្សារ AI» ដើម្បីទទួលបានសាច់រឿង ប្រយោគទាក់ទាញ និងឈុតសម្រាប់បញ្ជូនទៅ Timeline។'
                      : 'Fill in your product details on the left and click Generate AI Marketing Kit to create hooks, ad copy, and a Timeline-ready shot sequence.'}
                  </p>
                </div>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
