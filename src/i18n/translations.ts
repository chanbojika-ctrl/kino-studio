import { Language } from '../types/cinema';

export const TRANSLATIONS: Record<
  Language,
  {
    brand: string;
    navTimeline: string;
    navReels: string;
    navScreenplay: string;
    navStoryboard: string;
    navMarketing: string;
    navAgent: string;
    navModels: string;
    exportFilm: string;
    mediaBin: string;
    importMedia: string;
    voiceoverStudio: string;
    scoreSynth: string;
    inspector: string;
    timingMotion: string;
    colorGrading: string;
    titlesSubtitles: string;
    audioMixer: string;
    splitAtPlayhead: string;
    duplicateShot: string;
    deleteShot: string;
    addShot: string;
    resetProject: string;
    safeGuides: string;
    play: string;
    pause: string;
    aspectRatio: string;
    duration: string;
    cameraMove: string;
    transition: string;
    exposure: string;
    contrast: string;
    saturation: string;
    temperature: string;
    vignette: string;
    grain: string;
    lutPreset: string;
    titleOverlay: string;
    dialogueLine: string;
    generateVoForShot: string;
    screenplayHeading: string;
    screenplaySub: string;
    generateBreakdown: string;
    sendToTimeline: string;
    storyboardHeading: string;
    storyboardSub: string;
    enhancePrompt: string;
    agentHeading: string;
    agentSub: string;
    agentPlaceholder: string;
    send: string;
    modelsHeading: string;
    modelsSub: string;
  }
> = {
  km: {
    brand: 'KinoFlow Studio',
    navTimeline: 'ស្ទូឌីយោ',
    navReels: 'Reels 9:16',
    navScreenplay: 'សាច់រឿង',
    navStoryboard: 'ផ្ទាំងរូបភាព',
    navMarketing: 'ទីផ្សារ',
    navAgent: 'ភ្នាក់ងារដឹកនាំ',
    navModels: 'គំរូ និងក្រេឌីត',
    exportFilm: 'នាំចេញភាពយន្ត',
    mediaBin: 'ឃ្លាំងមេឌៀ និងសំឡេង',
    importMedia: 'នាំចូលវីដេអូ / រូបភាព',
    voiceoverStudio: 'សំឡេងពណ៌នា AI',
    scoreSynth: 'ភ្លេងបរិយាកាសភាពយន្ត',
    inspector: 'ការកែសម្រួលឈុត',
    timingMotion: 'រយៈពេល និងចលនាកាមេរ៉ា',
    colorGrading: 'ការកែពណ៌ភាពយន្ត',
    titlesSubtitles: 'ចំណងជើង និងអក្សររត់',
    audioMixer: 'ការគ្រប់គ្រងសំឡេង',
    splitAtPlayhead: 'កាត់ឈុត',
    duplicateShot: 'ចម្លងឈុត',
    deleteShot: 'លុបឈុត',
    addShot: 'បន្ថែមឈុត',
    resetProject: 'សម្អាត Timeline',
    safeGuides: 'បន្ទាត់ស៊ុមកាមេរ៉ា',
    play: 'ចាក់',
    pause: 'ផ្អាក',
    aspectRatio: 'សមាមាត្រស៊ុម',
    duration: 'រយៈពេល (វិនាទី)',
    cameraMove: 'ចលនាកាមេរ៉ា',
    transition: 'ការផ្លាស់ប្តូរឈុត',
    exposure: 'ពន្លឺ (Exposure)',
    contrast: 'កម្រិតផ្ទុយ (Contrast)',
    saturation: 'ពណ៌ឆ្អែត (Saturation)',
    temperature: 'សីតុណ្ហភាពពណ៌',
    vignette: 'ស្រមោលគែម (Vignette)',
    grain: 'គ្រាប់ហ្វីល (Film Grain)',
    lutPreset: 'ពណ៌គំរូភាពយន្ត (LUT)',
    titleOverlay: 'អក្សរលើអេក្រង់',
    dialogueLine: 'ពាក្យសន្ទនា / អក្សររត់',
    generateVoForShot: 'បង្កើតសំឡេង AI សម្រាប់ឈុតនេះ',
    screenplayHeading: 'ស្ថាបត្យករសាច់រឿង និងប្លង់ថត',
    screenplaySub: 'បំប្លែងគំនិតរឿងទៅជាតារាងប្លង់ថត កញ្ចក់កាមេរ៉ា ពន្លឺ និងពាក្យសន្ទនាដោយស្វ័យប្រវត្តិ។',
    generateBreakdown: 'បំបែកប្លង់ថតភាពយន្ត',
    sendToTimeline: 'បញ្ជូនឈុតទាំងអស់ទៅ Timeline',
    storyboardHeading: 'ផ្ទាំងរូបភាព និងប្រអប់បញ្ជា Flow',
    storyboardSub: 'ត្រួតពិនិត្យប្លង់ថតនីមួយៗ កញ្ចក់កាមេរ៉ា និងពាក្យបញ្ជាមុនពេលបង្កើត។',
    enhancePrompt: 'ពង្រឹងពាក្យបញ្ជាកាមេរ៉ា',
    agentHeading: 'ភ្នាក់ងារដឹកនាំភាពយន្ត AI',
    agentSub: 'ពិភាក្សាអំពីសាច់រឿង ប្លង់កាមេរ៉ា ពន្លឺ និងចង្វាក់កាត់ត (មិនប្រើក្រេឌីត Flow ទេ)។',
    agentPlaceholder: 'សួរអ្នកដឹកនាំរឿង AI ឧ. ស្នើសុំប្លង់ពន្លឺ និងកាមេរ៉ាសម្រាប់ឈុតភ្លៀង...',
    send: 'ផ្ញើសារ',
    modelsHeading: 'ម៉ូដែល AI ក្រេឌីតប្រចាំថ្ងៃ និងគម្រោងនាំចេញ',
    modelsSub: 'ពិនិត្យឈ្មោះម៉ូដែល និងតម្លៃក្រេឌីតនៅក្នុងប្រអប់បញ្ជា Flow មុនពេលបង្កើត។',
  },
  en: {
    brand: 'KinoFlow Studio',
    navTimeline: 'Timeline',
    navReels: 'Reels',
    navScreenplay: 'Screenplay',
    navStoryboard: 'Storyboard',
    navMarketing: 'Marketing',
    navAgent: 'Director Agent',
    navModels: 'Models & Credits',
    exportFilm: 'Export Film',
    mediaBin: 'Media & Audio Bin',
    importMedia: 'Import Video / Image',
    voiceoverStudio: 'AI Voiceover',
    scoreSynth: 'Ambient Score',
    inspector: 'Shot Inspector',
    timingMotion: 'Timing & Camera Motion',
    colorGrading: 'Color Grading & LUT',
    titlesSubtitles: 'Titles & Subtitles',
    audioMixer: 'Audio Mix',
    splitAtPlayhead: 'Split',
    duplicateShot: 'Duplicate',
    deleteShot: 'Delete',
    addShot: 'Add Shot',
    resetProject: 'Clear Timeline',
    safeGuides: 'Frame Guides',
    play: 'Play',
    pause: 'Pause',
    aspectRatio: 'Aspect Ratio',
    duration: 'Duration (sec)',
    cameraMove: 'Camera Motion',
    transition: 'Transition In',
    exposure: 'Exposure',
    contrast: 'Contrast',
    saturation: 'Saturation',
    temperature: 'Color Temp',
    vignette: 'Vignette',
    grain: 'Film Grain',
    lutPreset: 'Cinema LUT',
    titleOverlay: 'Title Overlay',
    dialogueLine: 'Dialogue / Subtitle',
    generateVoForShot: 'Generate AI Voiceover for Shot',
    screenplayHeading: 'Screenplay & Shot Architect',
    screenplaySub: 'Turn a logline or script into a structured camera shot list, lens specs, lighting notes, and dialogue.',
    generateBreakdown: 'Generate Shot Breakdown',
    sendToTimeline: 'Load Breakdown to Timeline',
    storyboardHeading: 'Visual Storyboard & Flow Prompt Box',
    storyboardSub: 'Review framing, lens specifications, and cinematography prompts before generation.',
    enhancePrompt: 'Enhance Cinema Prompt',
    agentHeading: 'AI Film Director Agent',
    agentSub: 'Brainstorm story beats, blocking, lighting ratios, and editing rhythm (0 Flow credits used).',
    agentPlaceholder: 'Ask the Director Agent e.g. Suggest a 35mm lighting setup for the rain alley shot...',
    send: 'Send',
    modelsHeading: 'Models, Daily Credits & Export Plans',
    modelsSub: 'Verify model names and credit costs in the Flow prompt box before generating.',
  },
};
