'use strict';

/**
 * Sintetizador de audio procedural 100% gratis para Reels Trimix (Node.js puro -> WAV 16-bit estéreo).
 * Inspirado en `ai-antigravity-video-skill/tools/mix.py`:
 *   - Cama musical moderna y energética (progresión I–vi–IV–V a 104 BPM: pad cálido + arpegio suave + pulso sub)
 *   - Efectos de sonido (SFX) redondeados por debajo de 4.5 kHz sin clicks molestos:
 *     `whoosh` en cortes de escena, `pop` en badges/precios y `sparkle` en el cierre CTA.
 *   - Master con soft-clip suave a -1.5 dBFS listo para Instagram y Facebook Reels (sin copyright, $0).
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
  lowPassInPlace(hi, 2100);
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

/**
 * Genera una pista WAV estéreo 16-bit con música ambiental moderna + SFX sincronizados a los cortes del Reel.
 */
function generateProceduralReelAudioWav(outWavPath, {
  durationSec = 12.0,
  cues = [
    { t: 0.22, type: 'pop', gain: 0.85, pan: -0.1 },
    { t: 3.02, type: 'whoosh', dur: 0.38, gain: 0.9, pan: 0.0 },
    { t: 3.55, type: 'pop', gain: 0.85, pan: 0.12 },
    { t: 6.22, type: 'whoosh', dur: 0.36, gain: 0.9, pan: 0.0 },
    { t: 9.20, type: 'whoosh', dur: 0.36, gain: 0.85, pan: 0.0 },
    { t: 9.48, type: 'sparkle', dur: 1.0, gain: 0.95, pan: 0.0 }
  ]
} = {}) {
  const dur = Math.max(3, Number(durationSec || 12));
  const totalSamples = Math.floor(dur * SAMPLE_RATE);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);
  const bed = new Float32Array(totalSamples);
  const rng = createRng(Math.round(dur * 1000) + 17);

  // 1) Cama musical energética pero elegante: I–vi–IV–V en 104 BPM
  const bpm = 104;
  const beatSec = 60 / bpm;
  const barSec = beatSec * 4;
  const chords = [
    [261.63, 329.63, 392.00], // C
    [220.00, 261.63, 329.63], // Am
    [174.61, 220.00, 261.63], // F
    [196.00, 246.94, 293.66]  // G
  ];
  const arpPattern = [0, 1, 2, 1, 2, 0, 1, 2];
  const numBars = Math.ceil(dur / barSec) + 1;

  for (let b = 0; b < numBars; b++) {
    const ch = chords[b % chords.length];
    const barStart = Math.floor(b * barSec * SAMPLE_RATE);
    const barSamples = Math.floor(barSec * SAMPLE_RATE);

    // Pad cálido + pulso sub suave
    for (let i = 0; i < barSamples && barStart + i < totalSamples; i++) {
      const t = i / SAMPLE_RATE;
      const e = Math.min(1, t / 0.32) * Math.min(1, (barSec - t) / 0.32);
      let pad = 0;
      for (let c = 0; c < ch.length; c++) {
        pad += Math.sin(2 * Math.PI * (ch[c] * 0.5) * t) + 0.24 * Math.sin(2 * Math.PI * ch[c] * t);
      }
      // Pulso rítmico sutil cada 2 tiempos
      const beatPos = (t % (beatSec * 2)) / (beatSec * 2);
      const subPulse = Math.sin(2 * Math.PI * (ch[0] * 0.25) * t) * Math.exp(-6.5 * beatPos) * 0.42;
      bed[barStart + i] += (pad * 0.11 + subPulse * 0.14) * e;
    }

    // Arpegio en corcheas
    for (let k = 0; k < 8; k++) {
      const noteFreq = ch[arpPattern[k]] * (k % 4 === 2 ? 2 : 1);
      const pStart = barStart + Math.floor(k * (beatSec / 2) * SAMPLE_RATE);
      const pLen = Math.floor(0.46 * SAMPLE_RATE);
      for (let i = 0; i < pLen && pStart + i < totalSamples; i++) {
        const pt = i / SAMPLE_RATE;
        const env = envelopeAt(pt, 0.46, 0.004, 7.2);
        bed[pStart + i] += (Math.sin(2 * Math.PI * noteFreq * pt) + 0.32 * Math.sin(4 * Math.PI * noteFreq * pt)) * env * 0.12;
      }
    }
  }

  lowPassInPlace(bed, 3000);

  // Normalizar cama musical con fade-in y fade-out suaves
  let bedMax = 1e-6;
  for (let i = 0; i < totalSamples; i++) {
    if (Math.abs(bed[i]) > bedMax) bedMax = Math.abs(bed[i]);
  }
  const bedGain = dbToGain(-11) / bedMax;
  const fadeInN = Math.floor(0.35 * SAMPLE_RATE);
  const fadeOutN = Math.floor(1.1 * SAMPLE_RATE);
  for (let i = 0; i < totalSamples; i++) {
    let f = 1;
    if (i < fadeInN) f *= i / Math.max(1, fadeInN);
    if (i > totalSamples - fadeOutN) f *= Math.max(0, (totalSamples - i) / Math.max(1, fadeOutN));
    const v = bed[i] * bedGain * f;
    // Ligera amplitud estéreo en el pad
    left[i] = v;
    right[i] = v * 0.985;
  }

  // 2) Mezclar SFX sincronizados en los momentos clave
  for (const cue of cues || []) {
    let sfx = null;
    let baseDb = -10;
    if (cue.type === 'whoosh') {
      sfx = synthWhoosh(cue.dur || 0.36, rng);
      baseDb = -11;
    } else if (cue.type === 'pop') {
      sfx = synthPop(cue.dur || 0.12);
      baseDb = -9;
    } else if (cue.type === 'sparkle') {
      sfx = synthSparkle(cue.dur || 1.0);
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

  // 3) Master con soft-clip suave a -1.5 dBFS
  let peak = 1e-6;
  for (let i = 0; i < totalSamples; i++) {
    left[i] = Math.tanh(left[i] * 1.15) / 1.15;
    right[i] = Math.tanh(right[i] * 1.15) / 1.15;
    const m = Math.max(Math.abs(left[i]), Math.abs(right[i]));
    if (m > peak) peak = m;
  }
  const norm = dbToGain(-1.5) / peak;

  // 4) Escribir WAV PCM 16-bit estéreo estándar
  const dataBytes = totalSamples * 4;
  const wav = Buffer.alloc(44 + dataBytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataBytes, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(2, 22); // Stereo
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
  return outWavPath;
}

module.exports = {
  generateProceduralReelAudioWav
};
