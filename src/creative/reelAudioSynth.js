'use strict';

/**
 * Sintetizador de audio multi-género 100% gratis para Reels Trimix (Node.js puro -> WAV 16-bit estéreo).
 * Genera pistas musicales REALES y claramente distintas según el estilo elegido por el usuario:
 *   - `upbeat_pop` (alias `music_sfx`): Pop comercial energético 122 BPM (kick 4x4, hi-hats, acordes pop, melodía pluck)
 *   - `electronic_trap`: Electrónica / Trap viral 128 BPM (sub-808 profundo, hi-hats rápidos, arpegio neón)
 *   - `cinematic_epic`: Cinematográfico / Épico 92 BPM (cuerdas amplias, pulso timpani, swells de metales)
 *   - `lofi_chill` (alias `music_soft`): Lo-Fi / Chill elegante 84 BPM (piano Rhodes 7ma cálido, groove suave)
 *   - `corporate_clean`: Corporativo / Tech limpio 112 BPM (marimba/kalimba brillante, acordes inspiradores)
 *   - `latin_urban`: Urbano / Ritmo Latino 98 BPM (patrón dembow kick-snare, stabs tropicales, bajo rítmico)
 * Respeta exactamente `durationSec` (8s, 10s, 12s, 15s, 20s, 30s) + SFX sincronizados a los cortes.
 */

const fs = require('fs');

const SAMPLE_RATE = 44100;

function dbToGain(db) {
  return Math.pow(10, db / 20);
}

function createRng(seed = 4219) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 4294967296) * 2 - 1;
  };
}

function lowPassInPlace(buf, cutoffHz, sr = SAMPLE_RATE) {
  const rc = 1 / (2 * Math.PI * Math.max(40, cutoffHz));
  const dt = 1 / sr;
  const alpha = dt / (rc + dt);
  let y = 0;
  for (let i = 0; i < buf.length; i++) {
    y += alpha * (buf[i] - y);
    buf[i] = y;
  }
  return buf;
}

function envelopeAt(t, dur, attack = 0.008, decayRate = 5.5) {
  if (t < 0 || t >= dur) return 0;
  if (t < attack) return t / Math.max(0.0005, attack);
  const rel = (t - attack) / Math.max(0.001, dur - attack);
  return Math.exp(-decayRate * rel);
}

function addKick(buf, startIdx, punchHz = 140, endHz = 46, durSec = 0.24, gain = 0.45) {
  const n = Math.floor(durSec * SAMPLE_RATE);
  let phase = 0;
  for (let i = 0; i < n && startIdx + i < buf.length; i++) {
    const t = i / SAMPLE_RATE;
    const f = endHz + (punchHz - endHz) * Math.exp(-26 * t);
    phase += (2 * Math.PI * f) / SAMPLE_RATE;
    const env = Math.exp(-11 * t);
    buf[startIdx + i] += Math.sin(phase) * env * gain;
  }
}

function addSnare(buf, startIdx, rng, durSec = 0.16, gain = 0.25) {
  const n = Math.floor(durSec * SAMPLE_RATE);
  let lp = 0;
  for (let i = 0; i < n && startIdx + i < buf.length; i++) {
    const t = i / SAMPLE_RATE;
    const noise = rng();
    lp += 0.35 * (noise - lp);
    const body = Math.sin(2 * Math.PI * 195 * t) * Math.exp(-28 * t);
    const env = Math.exp(-16 * t);
    buf[startIdx + i] += (lp * 0.75 + body * 0.45) * env * gain;
  }
}

function addHat(buf, startIdx, rng, durSec = 0.055, gain = 0.12) {
  const n = Math.floor(durSec * SAMPLE_RATE);
  let prev = 0;
  for (let i = 0; i < n && startIdx + i < buf.length; i++) {
    const t = i / SAMPLE_RATE;
    const raw = rng();
    const hp = raw - prev;
    prev = raw;
    buf[startIdx + i] += hp * Math.exp(-52 * t) * gain;
  }
}

function synthWhoosh(dur = 0.36, rng) {
  const n = Math.max(1, Math.floor(dur * SAMPLE_RATE));
  const lo = new Float32Array(n);
  const hi = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = rng();
    lo[i] = v;
    hi[i] = v;
  }
  lowPassInPlace(lo, 480);
  lowPassInPlace(hi, 2200);
  const out = new Float32Array(n);
  let maxAbs = 1e-6;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    const k = Math.sin(Math.PI * u);
    const val = (lo[i] * (1 - k) + hi[i] * k) * Math.pow(k, 1.45);
    out[i] = val;
    if (Math.abs(val) > maxAbs) maxAbs = Math.abs(val);
  }
  for (let i = 0; i < n; i++) out[i] = (out[i] / maxAbs) * 0.55;
  return out;
}

function synthPop(dur = 0.12) {
  const n = Math.max(1, Math.floor(dur * SAMPLE_RATE));
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const f = 560 * Math.pow(220 / 560, t / dur);
    phase += (2 * Math.PI * f) / SAMPLE_RATE;
    out[i] = Math.sin(phase) * envelopeAt(t, dur, 0.003, 6.5) * 0.72;
  }
  return lowPassInPlace(out, 2800);
}

function synthSparkle(dur = 1.05) {
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
  const n = Math.max(1, Math.floor((dur + 0.45) * SAMPLE_RATE));
  const out = new Float32Array(n);
  for (let k = 0; k < notes.length; k++) {
    const f = notes[k];
    const startIdx = Math.floor((k * dur) / notes.length * SAMPLE_RATE);
    const noteLen = Math.floor(0.45 * SAMPLE_RATE);
    for (let i = 0; i < noteLen && startIdx + i < n; i++) {
      const t = i / SAMPLE_RATE;
      const env = envelopeAt(t, 0.45, 0.005, 6.0);
      out[startIdx + i] += (Math.sin(2 * Math.PI * f * t) + 0.28 * Math.sin(4 * Math.PI * f * t)) * env * 0.24;
    }
  }
  return lowPassInPlace(out, 4200);
}

const GENRE_PROFILES = {
  upbeat_pop: {
    bpm: 122,
    chords: [
      [261.63, 329.63, 392.00], // C
      [196.00, 246.94, 293.66], // G
      [220.00, 261.63, 329.63], // Am
      [174.61, 220.00, 261.63]  // F
    ],
    arp: [0, 2, 1, 2, 0, 2, 1, 0],
    kickPattern: [0, 1, 2, 3],
    snarePattern: [1, 3],
    hatDiv: 2,
    cutoff: 3800,
    padGain: 0.11,
    arpGain: 0.16,
    bassOctave: 0.25,
    leadBright: 0.36
  },
  electronic_trap: {
    bpm: 128,
    chords: [
      [220.00, 261.63, 329.63], // Am
      [174.61, 220.00, 261.63], // F
      [196.00, 246.94, 293.66], // G
      [164.81, 196.00, 246.94]  // Em
    ],
    arp: [0, 0, 2, 1, 2, 0, 2, 1],
    kickPattern: [0, 1.5, 2.5],
    snarePattern: [1, 3],
    hatDiv: 4,
    cutoff: 4400,
    padGain: 0.08,
    arpGain: 0.19,
    bassOctave: 0.25,
    leadBright: 0.55
  },
  cinematic_epic: {
    bpm: 92,
    chords: [
      [146.83, 220.00, 293.66, 349.23], // Dm
      [116.54, 174.61, 233.08, 293.66], // Bb
      [130.81, 196.00, 261.63, 329.63], // C
      [146.83, 220.00, 293.66, 329.63]  // Dsus2
    ],
    arp: [0, 1, 2, 3, 2, 1, 2, 3],
    kickPattern: [0, 2],
    snarePattern: [],
    hatDiv: 0,
    cutoff: 2400,
    padGain: 0.19,
    arpGain: 0.09,
    bassOctave: 0.5,
    leadBright: 0.18
  },
  lofi_chill: {
    bpm: 84,
    chords: [
      [261.63, 329.63, 392.00, 493.88], // Cmaj7
      [220.00, 261.63, 329.63, 392.00], // Am7
      [174.61, 220.00, 261.63, 329.63], // Fmaj7
      [196.00, 246.94, 293.66, 349.23]  // G7
    ],
    arp: [0, 2, 1, 3, 2, 1, 0, 2],
    kickPattern: [0, 2.5],
    snarePattern: [1, 3],
    hatDiv: 2,
    cutoff: 1950,
    padGain: 0.16,
    arpGain: 0.10,
    bassOctave: 0.25,
    leadBright: 0.12
  },
  corporate_clean: {
    bpm: 112,
    chords: [
      [293.66, 369.99, 440.00], // D
      [220.00, 277.18, 329.63], // A
      [246.94, 293.66, 369.99], // Bm
      [196.00, 246.94, 293.66]  // G
    ],
    arp: [0, 1, 2, 1, 0, 2, 1, 2],
    kickPattern: [0, 2],
    snarePattern: [1, 3],
    hatDiv: 2,
    cutoff: 3200,
    padGain: 0.12,
    arpGain: 0.17,
    bassOctave: 0.25,
    leadBright: 0.24
  },
  latin_urban: {
    bpm: 98,
    chords: [
      [220.00, 261.63, 329.63], // Am
      [196.00, 246.94, 293.66], // G
      [174.61, 220.00, 261.63], // F
      [164.81, 207.65, 246.94]  // E
    ],
    arp: [0, 2, 1, 2, 0, 1, 2, 1],
    kickPattern: [0, 1, 2, 3],
    snarePattern: [0.75, 1.5, 2.75, 3.5], // Auténtico patrón dembow
    hatDiv: 2,
    cutoff: 3400,
    padGain: 0.10,
    arpGain: 0.18,
    bassOctave: 0.25,
    leadBright: 0.32
  }
};

function normalizeMusicStyle(raw = 'upbeat_pop') {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'music_sfx') return 'upbeat_pop';
  if (s === 'music_soft') return 'lofi_chill';
  if (GENRE_PROFILES[s]) return s;
  return 'upbeat_pop';
}

/**
 * Genera una pista WAV estéreo 16-bit con el género musical elegido + SFX sincronizados a los cortes del Reel.
 */
function generateProceduralReelAudioWav(outWavPath, {
  durationSec = 12.0,
  musicStyle = 'upbeat_pop',
  cues = null
} = {}) {
  const dur = Math.max(3, Number(durationSec || 12));
  const styleKey = normalizeMusicStyle(musicStyle);
  const prof = GENRE_PROFILES[styleKey] || GENRE_PROFILES.upbeat_pop;
  const totalSamples = Math.floor(dur * SAMPLE_RATE);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);
  const bed = new Float32Array(totalSamples);
  const rng = createRng(Math.round(dur * 1000) + styleKey.length * 97);

  const beatSec = 60 / prof.bpm;
  const barSec = beatSec * 4;
  const numBars = Math.ceil(dur / barSec) + 1;

  for (let b = 0; b < numBars; b++) {
    const ch = prof.chords[b % prof.chords.length];
    const barStart = Math.floor(b * barSec * SAMPLE_RATE);
    const barSamples = Math.floor(barSec * SAMPLE_RATE);

    // 1) Pad / acordes + línea de bajo
    for (let i = 0; i < barSamples && barStart + i < totalSamples; i++) {
      const t = i / SAMPLE_RATE;
      const e = Math.min(1, t / 0.22) * Math.min(1, (barSec - t) / 0.22);
      let pad = 0;
      for (let c = 0; c < ch.length; c++) {
        pad += Math.sin(2 * Math.PI * (ch[c] * 0.5) * t) + 0.25 * Math.sin(2 * Math.PI * ch[c] * t);
      }
      const beatPos = (t % beatSec) / beatSec;
      const bassPulse = Math.sin(2 * Math.PI * (ch[0] * prof.bassOctave) * t) * Math.exp(-5.0 * beatPos) * 0.45;
      bed[barStart + i] += (pad * prof.padGain + bassPulse * 0.16) * e;
    }

    // 2) Percusión característica del género (kick / snare / hi-hat)
    for (const kp of prof.kickPattern) {
      addKick(bed, barStart + Math.floor(kp * beatSec * SAMPLE_RATE), styleKey === 'electronic_trap' ? 160 : 130, 44, 0.26, styleKey === 'cinematic_epic' ? 0.34 : 0.42);
    }
    for (const sp of prof.snarePattern) {
      addSnare(bed, barStart + Math.floor(sp * beatSec * SAMPLE_RATE), rng, styleKey === 'latin_urban' ? 0.13 : 0.16, styleKey === 'lofi_chill' ? 0.16 : 0.25);
    }
    if (prof.hatDiv > 0) {
      const steps = 4 * prof.hatDiv;
      for (let h = 0; h < steps; h++) {
        const accent = (h % prof.hatDiv === 0) ? 1.0 : 0.55;
        addHat(bed, barStart + Math.floor((h / prof.hatDiv) * beatSec * SAMPLE_RATE), rng, 0.045, (styleKey === 'electronic_trap' ? 0.14 : 0.09) * accent);
      }
    }

    // 3) Melodía / arpegio distintivo del género
    for (let k = 0; k < 8; k++) {
      const noteFreq = ch[prof.arp[k] % ch.length] * (k % 4 === 2 ? 2 : 1);
      const pStart = barStart + Math.floor(k * (beatSec / 2) * SAMPLE_RATE);
      const pLen = Math.floor(0.42 * SAMPLE_RATE);
      for (let i = 0; i < pLen && pStart + i < totalSamples; i++) {
        const pt = i / SAMPLE_RATE;
        const env = envelopeAt(pt, 0.42, 0.004, styleKey === 'corporate_clean' ? 9.5 : 7.0);
        const harm = Math.sin(2 * Math.PI * noteFreq * pt)
          + prof.leadBright * Math.sin(4 * Math.PI * noteFreq * pt)
          + (prof.leadBright * 0.4) * Math.sin(6 * Math.PI * noteFreq * pt);
        bed[pStart + i] += harm * env * prof.arpGain;
      }
    }
  }

  lowPassInPlace(bed, prof.cutoff);

  // Normalizar cama musical con fade-in y fade-out suaves
  let bedMax = 1e-6;
  for (let i = 0; i < totalSamples; i++) {
    if (Math.abs(bed[i]) > bedMax) bedMax = Math.abs(bed[i]);
  }
  const bedGain = dbToGain(-10.5) / bedMax;
  const fadeInN = Math.floor(0.35 * SAMPLE_RATE);
  const fadeOutN = Math.floor(1.0 * SAMPLE_RATE);
  for (let i = 0; i < totalSamples; i++) {
    let f = 1;
    if (i < fadeInN) f *= i / Math.max(1, fadeInN);
    if (i > totalSamples - fadeOutN) f *= Math.max(0, (totalSamples - i) / Math.max(1, fadeOutN));
    const v = bed[i] * bedGain * f;
    left[i] = v;
    right[i] = v * 0.985;
  }

  const defaultCues = cues || [
    { t: 0.20, type: 'pop', gain: 0.85, pan: -0.1 },
    { t: Math.max(0.2, dur * 0.27 - 0.18), type: 'whoosh', dur: 0.36, gain: 0.85, pan: 0.0 },
    { t: Math.max(0.2, dur * 0.54 - 0.18), type: 'whoosh', dur: 0.36, gain: 0.85, pan: 0.0 },
    { t: Math.max(0.2, dur * 0.78 - 0.18), type: 'whoosh', dur: 0.36, gain: 0.85, pan: 0.0 },
    { t: Math.max(0.2, dur * 0.78 + 0.08), type: 'sparkle', dur: 0.95, gain: 0.9, pan: 0.0 }
  ];

  // Mezclar SFX sincronizados en los cortes
  for (const cue of defaultCues) {
    let sfx = null;
    let baseDb = -10;
    if (cue.type === 'whoosh') {
      sfx = synthWhoosh(cue.dur || 0.36, rng);
      baseDb = -11;
    } else if (cue.type === 'pop') {
      sfx = synthPop(cue.dur || 0.12);
      baseDb = -9;
    } else if (cue.type === 'sparkle') {
      sfx = synthSparkle(cue.dur || 0.95);
      baseDb = -10;
    }
    if (!sfx) continue;
    const g = dbToGain(baseDb) * Number(cue.gain ?? 1.0);
    const pan = Math.max(-0.8, Math.min(0.8, Number(cue.pan || 0)));
    const gL = g * (1 - Math.max(0, pan));
    const gR = g * (1 + Math.min(0, pan));
    const startIdx = Math.floor(Number(cue.t || 0) * SAMPLE_RATE);
    for (let i = 0; i < sfx.length; i++) {
      const idx = startIdx + i;
      if (idx < 0 || idx >= totalSamples) continue;
      left[idx] += sfx[i] * gL;
      right[idx] += sfx[i] * gR;
    }
  }

  // Master con soft-clip suave a -1.5 dBFS
  let peak = 1e-6;
  for (let i = 0; i < totalSamples; i++) {
    left[i] = Math.tanh(left[i] * 1.15) / 1.15;
    right[i] = Math.tanh(right[i] * 1.15) / 1.15;
    const m = Math.max(Math.abs(left[i]), Math.abs(right[i]));
    if (m > peak) peak = m;
  }
  const norm = dbToGain(-1.5) / peak;

  // Escribir WAV PCM 16-bit estéreo
  const dataBytes = totalSamples * 4;
  const wav = Buffer.alloc(44 + dataBytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataBytes, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(SAMPLE_RATE * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataBytes, 40);

  let off = 44;
  for (let i = 0; i < totalSamples; i++) {
    const l = Math.max(-1, Math.min(1, left[i] * norm));
    const r = Math.max(-1, Math.min(1, right[i] * norm));
    wav.writeInt16LE(Math.round(l * 32767), off);
    wav.writeInt16LE(Math.round(r * 32767), off + 2);
    off += 4;
  }

  fs.writeFileSync(outWavPath, wav);
  return { outWavPath, durationSec: dur, sampleRate: SAMPLE_RATE, musicStyle: styleKey, bpm: prof.bpm };
}

module.exports = {
  SAMPLE_RATE,
  GENRE_PROFILES,
  normalizeMusicStyle,
  generateProceduralReelAudioWav
};
