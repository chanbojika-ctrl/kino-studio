import { encodeAudioBufferToWavBlob } from './audioProcessor';

export interface SoundFxPreset {
  id:
    | 'whoosh_swoosh'
    | 'cinema_boom'
    | 'pop_ding'
    | 'shutter_click'
    | 'glitch_spark'
    | 'tension_riser'
    | 'coin_chime'
    | 'thunder_crack';
  nameKm: string;
  nameEn: string;
  categoryKm: string;
  categoryEn: string;
  durationSec: number;
}

export const SOUND_FX_LIBRARY: SoundFxPreset[] = [
  {
    id: 'whoosh_swoosh',
    nameKm: 'ខ្យល់កាត់ឈុត (Whoosh)',
    nameEn: 'Cinema Whoosh',
    categoryKm: 'ប្ដូរឈុត',
    categoryEn: 'Transition',
    durationSec: 1.1,
  },
  {
    id: 'cinema_boom',
    nameKm: 'បុកបាសភាពយន្ត (Boom)',
    nameEn: 'Sub Impact Boom',
    categoryKm: 'ទម្ងន់ធ្ងន់',
    categoryEn: 'Impact',
    durationSec: 1.8,
  },
  {
    id: 'pop_ding',
    nameKm: 'សំឡេង Pop / UI Ding',
    nameEn: 'Crisp Pop Ding',
    categoryKm: 'អក្សរ & ស្ទីគ័រ',
    categoryEn: 'Social UI',
    durationSec: 0.8,
  },
  {
    id: 'shutter_click',
    nameKm: 'ចុចថតកាមេរ៉ា (Shutter)',
    nameEn: 'Camera Shutter',
    categoryKm: 'កាមេរ៉ា',
    categoryEn: 'Camera',
    durationSec: 0.8,
  },
  {
    id: 'glitch_spark',
    nameKm: 'ឆក់ Glitch ឌីជីថល',
    nameEn: 'Digital Glitch',
    categoryKm: 'អេហ្វិក',
    categoryEn: 'FX',
    durationSec: 0.9,
  },
  {
    id: 'tension_riser',
    nameKm: 'សំឡេងកើនភាពភ័យរន្ធត់',
    nameEn: 'Suspense Riser',
    categoryKm: 'ភាពយន្ត',
    categoryEn: 'Riser',
    durationSec: 2.4,
  },
  {
    id: 'coin_chime',
    nameKm: 'លុយ & ប្រូម៉ូសិន (Chime)',
    nameEn: 'Promo Coin Chime',
    categoryKm: 'លក់ដូរ',
    categoryEn: 'Promo',
    durationSec: 1.0,
  },
  {
    id: 'thunder_crack',
    nameKm: 'ផ្គរលាន់ (Thunder)',
    nameEn: 'Thunder Crack',
    categoryKm: 'បរិយាកាស',
    categoryEn: 'Atmosphere',
    durationSec: 2.2,
  },
];

export async function generateSfxWavBlob(
  id: SoundFxPreset['id']
): Promise<{ wavBlob: Blob; durationSec: number }> {
  const preset = SOUND_FX_LIBRARY.find((s) => s.id === id) ?? SOUND_FX_LIBRARY[0];
  const sampleRate = 44100;
  const dur = preset.durationSec;
  const offline = new OfflineAudioContext(1, Math.ceil(sampleRate * dur), sampleRate);

  const noiseBuffer = offline.createBuffer(1, Math.ceil(sampleRate * dur), sampleRate);
  const nd = noiseBuffer.getChannelData(0);
  for (let i = 0; i < nd.length; i++) {
    nd[i] = Math.random() * 2 - 1;
  }

  if (id === 'whoosh_swoosh') {
    const src = offline.createBufferSource();
    src.buffer = noiseBuffer;
    const bp = offline.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(180, 0);
    bp.frequency.exponentialRampToValueAtTime(2800, dur * 0.45);
    bp.frequency.exponentialRampToValueAtTime(220, dur);
    const g = offline.createGain();
    g.gain.setValueAtTime(0.001, 0);
    g.gain.linearRampToValueAtTime(0.88, dur * 0.42);
    g.gain.exponentialRampToValueAtTime(0.001, dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(offline.destination);
    src.start(0);
  } else if (id === 'cinema_boom') {
    const osc = offline.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, 0);
    osc.frequency.exponentialRampToValueAtTime(34, dur * 0.85);
    const g = offline.createGain();
    g.gain.setValueAtTime(0.95, 0);
    g.gain.exponentialRampToValueAtTime(0.001, dur);
    osc.connect(g);
    g.connect(offline.destination);
    osc.start(0);
    osc.stop(dur);

    const nSrc = offline.createBufferSource();
    nSrc.buffer = noiseBuffer;
    const lp = offline.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, 0);
    lp.frequency.exponentialRampToValueAtTime(120, 0.5);
    const ng = offline.createGain();
    ng.gain.setValueAtTime(0.55, 0);
    ng.gain.exponentialRampToValueAtTime(0.001, 0.45);
    nSrc.connect(lp);
    lp.connect(ng);
    ng.connect(offline.destination);
    nSrc.start(0);
  } else if (id === 'pop_ding') {
    const pop = offline.createOscillator();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(380, 0);
    pop.frequency.exponentialRampToValueAtTime(1180, 0.08);
    const pg = offline.createGain();
    pg.gain.setValueAtTime(0.8, 0);
    pg.gain.exponentialRampToValueAtTime(0.001, 0.16);
    pop.connect(pg);
    pg.connect(offline.destination);
    pop.start(0);
    pop.stop(0.18);

    const ding = offline.createOscillator();
    ding.type = 'triangle';
    ding.frequency.setValueAtTime(1567.98, 0.06);
    const dg = offline.createGain();
    dg.gain.setValueAtTime(0.001, 0.05);
    dg.gain.linearRampToValueAtTime(0.55, 0.08);
    dg.gain.exponentialRampToValueAtTime(0.001, dur);
    ding.connect(dg);
    dg.connect(offline.destination);
    ding.start(0.06);
    ding.stop(dur);
  } else if (id === 'shutter_click') {
    [0, 0.075].forEach((offset) => {
      const nSrc = offline.createBufferSource();
      nSrc.buffer = noiseBuffer;
      const hp = offline.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1800;
      const g = offline.createGain();
      g.gain.setValueAtTime(0.85, offset);
      g.gain.exponentialRampToValueAtTime(0.001, offset + 0.045);
      nSrc.connect(hp);
      hp.connect(g);
      g.connect(offline.destination);
      nSrc.start(offset, 0, 0.06);
    });
  } else if (id === 'glitch_spark') {
    const osc = offline.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, 0);
    osc.frequency.setValueAtTime(980, 0.12);
    osc.frequency.setValueAtTime(220, 0.25);
    osc.frequency.setValueAtTime(1840, 0.4);
    osc.frequency.setValueAtTime(90, 0.58);
    const g = offline.createGain();
    g.gain.setValueAtTime(0.5, 0);
    g.gain.setValueAtTime(0.08, 0.18);
    g.gain.setValueAtTime(0.65, 0.36);
    g.gain.exponentialRampToValueAtTime(0.001, dur);
    osc.connect(g);
    g.connect(offline.destination);
    osc.start(0);
    osc.stop(dur);
  } else if (id === 'tension_riser') {
    const osc1 = offline.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(75, 0);
    osc1.frequency.exponentialRampToValueAtTime(520, dur * 0.92);
    const lp = offline.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(300, 0);
    lp.frequency.exponentialRampToValueAtTime(3400, dur * 0.92);
    const g = offline.createGain();
    g.gain.setValueAtTime(0.02, 0);
    g.gain.linearRampToValueAtTime(0.75, dur * 0.9);
    g.gain.exponentialRampToValueAtTime(0.001, dur);
    osc1.connect(lp);
    lp.connect(g);
    g.connect(offline.destination);
    osc1.start(0);
    osc1.stop(dur);
  } else if (id === 'coin_chime') {
    [987.77, 1318.51].forEach((freq, idx) => {
      const start = idx * 0.09;
      const osc = offline.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      const g = offline.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.65, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, dur);
      osc.connect(g);
      g.connect(offline.destination);
      osc.start(start);
      osc.stop(dur);
    });
  } else {
    // thunder_crack
    const nSrc = offline.createBufferSource();
    nSrc.buffer = noiseBuffer;
    const lp = offline.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, 0);
    lp.frequency.exponentialRampToValueAtTime(160, dur);
    const g = offline.createGain();
    g.gain.setValueAtTime(0.95, 0);
    g.gain.exponentialRampToValueAtTime(0.18, 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, dur);
    nSrc.connect(lp);
    lp.connect(g);
    g.connect(offline.destination);
    nSrc.start(0);
  }

  const rendered = await offline.startRendering();
  return {
    wavBlob: encodeAudioBufferToWavBlob(rendered),
    durationSec: dur,
  };
}
