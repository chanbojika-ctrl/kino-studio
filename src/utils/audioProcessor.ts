/**
 * Encodes a mono/stereo AudioBuffer to a 16-bit PCM WAV Blob.
 */
function encodeAudioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // 16-bit
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

/**
 * Applies subtle pitch register and speaking tempo shaping to a synthesized TTS WAV Data URL
 * using an OfflineAudioContext, returning a fresh WAV Data URL ready for playback & export.
 */
export async function shapeVoiceAudioDataUrl(
  audioDataUrl: string,
  pitchSemitones = 0,
  speakingRate = 1
): Promise<{ audioDataUrl: string; durationSec: number }> {
  const cleanPitch = Math.max(-5, Math.min(5, Number(pitchSemitones) || 0));
  const cleanRate = Math.max(0.8, Math.min(1.25, Number(speakingRate) || 1));

  // Fast path if virtually unchanged
  if (Math.abs(cleanPitch) < 0.12 && Math.abs(cleanRate - 1) < 0.02) {
    const dur = await measureAudioDuration(audioDataUrl);
    return { audioDataUrl, durationSec: dur };
  }

  try {
    const resp = await fetch(audioDataUrl);
    const arrBuf = await resp.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const tempCtx = new AudioCtx();
    const decoded = await tempCtx.decodeAudioData(arrBuf);
    await tempCtx.close().catch(() => {});

    // Combined rate factor shifts both pitch subtly & cadence naturally for voice cloning character
    const pitchRatio = Math.pow(2, cleanPitch / 12);
    const effectiveRate = Math.max(0.76, Math.min(1.32, pitchRatio * (0.4 + 0.6 * cleanRate)));
    const outLength = Math.max(1024, Math.ceil(decoded.length / effectiveRate));

    const offline = new OfflineAudioContext(
      decoded.numberOfChannels,
      outLength,
      decoded.sampleRate
    );
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.playbackRate.value = effectiveRate;

    // Gentle vocal presence shelf so pitch-shifted voices stay crisp & intelligible
    const presence = offline.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = cleanPitch < 0 ? 1800 : 2600;
    presence.Q.value = 1.1;
    presence.gain.value = 1.8;

    src.connect(presence);
    presence.connect(offline.destination);
    src.start(0);

    const rendered = await offline.startRendering();
    const wavBlob = encodeAudioBufferToWavBlob(rendered);
    const shapedDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(wavBlob);
    });

    return {
      audioDataUrl: shapedDataUrl || audioDataUrl,
      durationSec: Math.max(1, Number(rendered.duration.toFixed(2))),
    };
  } catch {
    const dur = await measureAudioDuration(audioDataUrl);
    return { audioDataUrl, durationSec: dur };
  }
}

export async function measureAudioDuration(url: string): Promise<number> {
  return new Promise<number>((resolve) => {
    const audio = new Audio(url);
    audio.onloadedmetadata = () => {
      resolve(Math.max(1.5, Number((audio.duration || 4).toFixed(2))));
    };
    audio.onerror = () => resolve(4);
  });
}
