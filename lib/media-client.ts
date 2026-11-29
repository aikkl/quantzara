// Browser-only helpers for media files: a thumbnail from a video, and a short voice sample from audio.

/** Grabs a frame ~1s in as a JPEG thumbnail, plus the video's length in seconds. */
export function frameThumb(file: File, at = 1): Promise<{ blob: Blob | null; seconds: number | null }> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.muted = true; v.preload = "metadata"; v.playsInline = true;
    const url = URL.createObjectURL(file);
    const done = (blob: Blob | null) => { URL.revokeObjectURL(url); resolve({ blob, seconds: Math.round(v.duration) || null }); };
    v.onloadedmetadata = () => { v.currentTime = Math.min(at, (v.duration || 2) / 2); };
    v.onseeked = () => {
      const c = document.createElement("canvas");
      const scale = Math.min(1, 720 / (v.videoWidth || 720));
      c.width = Math.round((v.videoWidth || 720) * scale); c.height = Math.round((v.videoHeight || 1280) * scale);
      c.getContext("2d")?.drawImage(v, 0, 0, c.width, c.height);
      c.toBlob((b) => done(b), "image/jpeg", 0.82);
    };
    v.onerror = () => done(null);
    v.src = url;
  });
}

/** Cuts `seconds` of audio starting at `start` from an audio or video file, as a mono 16-bit WAV. */
export async function cutVoiceSample(file: File, start: number, seconds = 15): Promise<Blob> {
  const ctx = new AudioContext();
  try {
    const audio = await ctx.decodeAudioData(await file.arrayBuffer());
    const rate = audio.sampleRate;
    const from = Math.max(0, Math.min(Math.floor(start * rate), audio.length - 1));
    const to = Math.min(audio.length, from + Math.floor(seconds * rate));
    const mono = new Float32Array(to - from);
    for (let ch = 0; ch < audio.numberOfChannels; ch++) {
      const data = audio.getChannelData(ch).subarray(from, to);
      for (let i = 0; i < data.length; i++) mono[i] += data[i] / audio.numberOfChannels;
    }
    const fade = Math.min(mono.length / 2, Math.floor(rate * 0.05));
    for (let i = 0; i < fade; i++) { mono[i] *= i / fade; mono[mono.length - 1 - i] *= i / fade; }
    return wav(mono, rate);
  } finally {
    ctx.close().catch(() => {});
  }
}

function wav(samples: Float32Array, rate: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + samples.length * 2, true); str(8, "WAVE");
  str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 0x7fff, true);
  return new Blob([buf], { type: "audio/wav" });
}

export const safeName = (s: string) => s.toLowerCase().replace(/[^a-z0-9.\-]+/g, "-").replace(/^-+|-+$/g, "").slice(-80) || "file";
export const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
