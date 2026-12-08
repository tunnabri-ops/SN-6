// Offline rendering: events -> 16-bit PCM WAV, and events -> Standard MIDI File.
import { midiToFreq } from "./song.js";

export const INSTRUMENTS = ["sine", "triangle", "square", "saw", "pluck", "pad", "bass", "drums"];

function wave(instrument, phase) {
  const p = phase - Math.floor(phase);
  switch (instrument) {
    case "sine": case "pad": case "bass": return Math.sin(2 * Math.PI * p);
    case "triangle": return 2 * Math.abs(2 * p - 1) - 1;
    case "square": return p < 0.5 ? 0.6 : -0.6;
    case "saw": case "pluck": return 2 * p - 1;
    default: return Math.sin(2 * Math.PI * p);
  }
}

function envelope(instrument, t, dur) {
  const attack = instrument === "pad" ? Math.min(0.25, dur * 0.4) : 0.005;
  const release = instrument === "pluck" ? Math.min(dur, 0.9) : Math.min(0.12, dur * 0.3);
  let a = Math.min(1, t / attack);
  if (instrument === "pluck") a *= Math.exp(-3.2 * t);
  if (t > dur - release) a *= Math.max(0, (dur - t) / release);
  return a;
}

// Deterministic noise so renders are reproducible in tests.
function noiseGen(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0x80000000 - 1; };
}

export function renderPcm(songObj, { sampleRate = 44100, tailSeconds = 0.4 } = {}) {
  const secPerBeat = 60 / songObj.bpm;
  const total = Math.ceil((songObj.durationSeconds + tailSeconds) * sampleRate);
  const mix = new Float32Array(total);
  for (const e of songObj.compile()) {
    const start = Math.floor(e.beat * secPerBeat * sampleRate);
    const dur = Math.max(e.dur * secPerBeat, e.drum ? 0.25 : 0.05);
    const frames = Math.min(total - start, Math.ceil(dur * sampleRate));
    if (frames <= 0) continue;
    const amp = 0.22 * e.velocity * (e.gain ?? 1);
    if (e.instrument === "drums") {
      const noise = noiseGen(1234 + e.midi * 77 + start);
      for (let i = 0; i < frames; i++) {
        const t = i / sampleRate;
        let v = 0;
        if (e.drum === "k") v = Math.sin(2 * Math.PI * (120 * Math.exp(-18 * t) + 42) * t) * Math.exp(-9 * t);
        else if (e.drum === "s") v = (noise() * 0.7 + Math.sin(2 * Math.PI * 190 * t) * 0.3) * Math.exp(-16 * t);
        else if (e.drum === "c") v = noise() * Math.exp(-11 * t) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 30 * t));
        else v = noise() * Math.exp(-(e.drum === "o" ? 9 : 42) * t); // hats
        mix[start + i] += v * amp * 1.6;
      }
      continue;
    }
    const freq = midiToFreq(e.midi);
    const harmonics = e.instrument === "pad" ? [1, 0.5, 0.25]
      : e.instrument === "bass" ? [1, 0.35] : [1];
    for (let i = 0; i < frames; i++) {
      const t = i / sampleRate;
      let v = 0;
      harmonics.forEach((h, idx) => { v += h * wave(e.instrument, freq * (idx + 1) * t); });
      if (e.instrument === "pad") v += 0.4 * wave("sine", freq * 1.003 * t); // gentle detune
      mix[start + i] += v * amp * envelope(e.instrument, t, dur);
    }
  }
  // Soft-clip so dense chords never wrap the 16-bit range.
  for (let i = 0; i < mix.length; i++) mix[i] = Math.tanh(mix[i]);
  return { pcm: mix, sampleRate };
}

export function encodeWav({ pcm, sampleRate }) {
  const bytes = 44 + pcm.length * 2;
  const buf = new ArrayBuffer(bytes);
  const v = new DataView(buf);
  const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, "RIFF"); v.setUint32(4, bytes - 8, true); writeStr(8, "WAVE");
  writeStr(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, 1, true); v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  writeStr(36, "data"); v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) {
    v.setInt16(44 + i * 2, Math.max(-32768, Math.min(32767, Math.round(pcm[i] * 32767))), true);
  }
  return new Uint8Array(buf);
}

export const renderWav = (songObj, opts) => encodeWav(renderPcm(songObj, opts));

// --- Standard MIDI File (format 1, one track per song track) ---
function vlq(value) {
  const out = [value & 0x7f];
  value >>= 7;
  while (value > 0) { out.unshift((value & 0x7f) | 0x80); value >>= 7; }
  return out;
}

export function encodeMidi(songObj, { ticksPerBeat = 480 } = {}) {
  const chunks = [];
  const push32 = (arr, n) => arr.push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
  const header = [];
  header.push(...[... "MThd"].map((c) => c.charCodeAt(0)));
  push32(header, 6); header.push(0, 1);
  const trackCount = songObj.tracks.length + 1;
  header.push((trackCount >> 8) & 255, trackCount & 255, (ticksPerBeat >> 8) & 255, ticksPerBeat & 255);
  chunks.push(header);

  const meta = [0, 0xff, 0x51, 3];
  const mpqn = Math.round(60000000 / songObj.bpm);
  meta.push((mpqn >> 16) & 255, (mpqn >> 8) & 255, mpqn & 255, 0, 0xff, 0x2f, 0);
  chunks.push(trackChunk(meta));

  songObj.tracks.forEach((t, idx) => {
    const channel = t.instrument === "drums" ? 9 : idx % 9 === 9 ? 0 : idx % 16 === 9 ? 10 : idx % 16;
    const msgs = [];
    for (const e of t.events) {
      const on = Math.round(e.beat * ticksPerBeat);
      const off = Math.round((e.beat + Math.max(e.dur, 0.05)) * ticksPerBeat);
      msgs.push({ tick: on, bytes: [0x90 | channel, e.midi & 0x7f, Math.round(e.velocity * 127)] });
      msgs.push({ tick: off, bytes: [0x80 | channel, e.midi & 0x7f, 0] });
    }
    msgs.sort((a, b) => a.tick - b.tick || a.bytes[0] - b.bytes[0]);
    const data = [];
    let last = 0;
    for (const m of msgs) { data.push(...vlq(m.tick - last), ...m.bytes); last = m.tick; }
    data.push(0, 0xff, 0x2f, 0);
    chunks.push(trackChunk(data));
  });

  return new Uint8Array(chunks.flat());

  function trackChunk(data) {
    const head = [..."MTrk"].map((c) => c.charCodeAt(0));
    push32(head, data.length);
    return [...head, ...data];
  }
}
