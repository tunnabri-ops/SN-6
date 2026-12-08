// SN-6 core: write a song in a few lines, compile it to note events,
// then render it to WAV or MIDI. Zero dependencies, runs in Node and browsers.

const SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function noteToMidi(name) {
  const m = /^([A-Ga-g])([#b]?)(-?\d+)$/.exec(String(name).trim());
  if (!m) throw new Error(`Bad note name: ${name}`);
  let semi = SEMITONES[m[1].toUpperCase()];
  if (m[2] === "#") semi += 1;
  if (m[2] === "b") semi -= 1;
  return 12 * (Number(m[3]) + 1) + semi;
}

export function midiToName(midi) {
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  return names[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
}

export const midiToFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

const CHORD_QUALITIES = {
  "": [0, 4, 7], maj: [0, 4, 7], m: [0, 3, 7], min: [0, 3, 7],
  dim: [0, 3, 6], aug: [0, 4, 8], sus2: [0, 2, 7], sus4: [0, 5, 7],
  "7": [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10],
  "6": [0, 4, 7, 9], m6: [0, 3, 7, 9], add9: [0, 4, 7, 14],
};

export function chordNotes(symbol, octave = 4) {
  const m = /^([A-G])([#b]?)(maj7|m7|maj|min|dim|aug|sus2|sus4|add9|m6|7|6|m)?$/.exec(symbol.trim());
  if (!m) throw new Error(`Bad chord symbol: ${symbol}`);
  const root = noteToMidi(m[1] + m[2] + octave);
  return CHORD_QUALITIES[m[3] || ""].map((iv) => root + iv);
}

// Parse one track's note string. Tokens are space separated:
//   C4  F#3  Bb2        a note (1 beat by default)
//   C4:2  E4:0.5        explicit length in beats
//   C4+E4+G4            a chord
//   Am  F  G7           a chord symbol (root position, octave 4)
//   -                   a rest (use -:2 for a longer rest)
//   C4*4                repeat the token 4 times
//   [C4 E4 G4]:0.25     a group; each note inside gets the given length
export function parseNotes(text, { octave = 4 } = {}) {
  const events = [];
  let beat = 0;
  const tokens = tokenize(text);
  for (const token of tokens) {
    const { body, beats, repeat } = splitToken(token);
    for (let r = 0; r < repeat; r++) {
      if (body.startsWith("[")) {
        const inner = body.slice(1, -1).trim().split(/\s+/).filter(Boolean);
        for (const part of inner) {
          pushToken(events, part, beat, beats);
          beat += beats;
        }
      } else {
        pushToken(events, body, beat, beats);
        beat += beats;
      }
    }
  }
  return { events, lengthBeats: beat };

  function pushToken(list, body, at, dur) {
    if (body === "-" || body === "_") return;
    if (body.includes("+")) {
      for (const part of body.split("+")) {
        list.push({ beat: at, dur, midi: noteToMidi(part), velocity: 0.9 });
      }
      return;
    }
    if (/^[A-Ga-g][#b]?-?\d+$/.test(body)) {
      list.push({ beat: at, dur, midi: noteToMidi(body), velocity: 0.9 });
      return;
    }
    for (const midi of chordNotes(body, octave)) {
      list.push({ beat: at, dur, midi, velocity: 0.75 });
    }
  }
}

function tokenize(text) {
  const tokens = [];
  let depth = 0, current = "";
  for (const ch of String(text)) {
    if (ch === "[") depth++;
    if (ch === "]") depth--;
    if (/\s/.test(ch) && depth === 0) {
      if (current) tokens.push(current);
      current = "";
    } else current += ch;
  }
  if (current) tokens.push(current);
  return tokens;
}

function splitToken(token) {
  let repeat = 1, beats = 1, body = token;
  const rep = /\*(\d+)$/.exec(body);
  if (rep) { repeat = Number(rep[1]); body = body.slice(0, rep.index); }
  const len = /:([\d.]+)$/.exec(body);
  if (len) { beats = Number(len[1]); body = body.slice(0, len.index); }
  if (!(beats > 0)) throw new Error(`Bad length in token: ${token}`);
  return { body, beats, repeat };
}

// Drum patterns: one character per step.
//   k kick   s snare   h closed hat   o open hat   c clap   . rest
// stepsPerBeat defaults to 4 (sixteenth notes).
export const DRUM_NOTES = { k: 36, s: 38, h: 42, o: 46, c: 39 };
export function parseDrums(pattern, { stepsPerBeat = 4 } = {}) {
  const events = [];
  const clean = String(pattern).replace(/[\s|]/g, "");
  [...clean].forEach((ch, i) => {
    if (ch === "." || ch === "-") return;
    if (!(ch in DRUM_NOTES)) throw new Error(`Bad drum step: ${ch}`);
    events.push({
      beat: i / stepsPerBeat, dur: 1 / stepsPerBeat,
      midi: DRUM_NOTES[ch], velocity: ch === "h" ? 0.5 : 0.95, drum: ch,
    });
  });
  return { events, lengthBeats: clean.length / stepsPerBeat };
}

export class Song {
  constructor({ title = "Untitled", bpm = 120, swing = 0 } = {}) {
    if (!(bpm > 0)) throw new Error("bpm must be positive");
    this.title = title; this.bpm = bpm; this.swing = swing;
    this.tracks = [];
  }

  track(name, instrument, notes, opts = {}) {
    const { events, lengthBeats } = parseNotes(notes, opts);
    this.tracks.push({ name, instrument, events, lengthBeats, gain: opts.gain ?? 1, octave: opts.octave ?? 4 });
    return this;
  }

  drums(name, pattern, opts = {}) {
    const { events, lengthBeats } = parseDrums(pattern, opts);
    this.tracks.push({ name, instrument: "drums", events, lengthBeats, gain: opts.gain ?? 1 });
    return this;
  }

  // Repeat every track until the song is at least `bars` bars of 4 beats.
  loopTo(bars) {
    const target = bars * 4;
    for (const t of this.tracks) {
      if (!t.lengthBeats) continue;
      const base = [...t.events];
      let offset = t.lengthBeats;
      while (offset < target) {
        for (const e of base) t.events.push({ ...e, beat: e.beat + offset });
        offset += t.lengthBeats;
      }
      t.lengthBeats = Math.max(t.lengthBeats, target);
    }
    return this;
  }

  transpose(semitones) {
    for (const t of this.tracks) {
      if (t.instrument === "drums") continue;
      for (const e of t.events) e.midi += semitones;
    }
    return this;
  }

  get lengthBeats() {
    return Math.max(0, ...this.tracks.map((t) => t.lengthBeats));
  }
  get durationSeconds() {
    return (this.lengthBeats * 60) / this.bpm;
  }

  // Flat, time-sorted event list with swing applied to off-beats.
  compile() {
    const out = [];
    for (const t of this.tracks) {
      for (const e of t.events) {
        let beat = e.beat;
        if (this.swing && Math.abs(beat % 1 - 0.5) < 1e-9) beat += this.swing * 0.5;
        out.push({ ...e, beat, track: t.name, instrument: t.instrument, gain: t.gain });
      }
    }
    return out.sort((a, b) => a.beat - b.beat || a.midi - b.midi);
  }

  info() {
    const events = this.compile();
    const pitched = events.filter((e) => e.instrument !== "drums");
    return {
      title: this.title, bpm: this.bpm,
      tracks: this.tracks.map((t) => ({ name: t.name, instrument: t.instrument, notes: t.events.length })),
      lengthBeats: this.lengthBeats,
      durationSeconds: Number(this.durationSeconds.toFixed(2)),
      totalNotes: events.length,
      pitchRange: pitched.length
        ? [midiToName(Math.min(...pitched.map((e) => e.midi))),
           midiToName(Math.max(...pitched.map((e) => e.midi)))]
        : null,
    };
  }
}

export const song = (opts) => new Song(opts);

// Text format (.sn6): header lines "title:", "bpm:", "swing:", then
// "track <name> <instrument>: <notes>" and "drums <name>: <pattern>".
// Lines starting with # are comments. A track may span several lines;
// continuation lines start with whitespace or ">".
export function parseSongText(text) {
  const opts = {};
  const pending = [];
  let current = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const head = /^(title|bpm|swing)\s*:\s*(.+)$/i.exec(line);
    if (head && !current) {
      opts[head[1].toLowerCase()] = head[1].toLowerCase() === "title" ? head[2] : Number(head[2]);
      continue;
    }
    const track = /^track\s+(\S+)\s+(\S+)\s*:\s*(.*)$/i.exec(line);
    const drums = /^drums\s+(\S+)\s*:\s*(.*)$/i.exec(line);
    if (track) { current = { kind: "track", name: track[1], instrument: track[2], body: track[3] }; pending.push(current); }
    else if (drums) { current = { kind: "drums", name: drums[1], body: drums[2] }; pending.push(current); }
    else if (current) current.body += " " + line.replace(/^>\s*/, "");
    else throw new Error(`Cannot parse line: ${raw}`);
  }
  if (!pending.length) throw new Error("Song has no tracks");
  const s = new Song(opts);
  for (const p of pending) {
    if (p.kind === "drums") s.drums(p.name, p.body);
    else s.track(p.name, p.instrument, p.body);
  }
  return s;
}
