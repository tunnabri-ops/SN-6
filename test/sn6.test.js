import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { noteToMidi, midiToName, chordNotes, parseNotes, parseDrums, song, parseSongText } from "../src/song.js";
import { renderPcm, renderWav, encodeMidi } from "../src/render.js";

test("note names map to MIDI numbers", () => {
  assert.equal(noteToMidi("C4"), 60);
  assert.equal(noteToMidi("A4"), 69);
  assert.equal(noteToMidi("F#3"), 54);
  assert.equal(noteToMidi("Bb2"), 46);
  assert.throws(() => noteToMidi("H4"));
});

test("midi names round-trip", () => {
  for (const m of [21, 60, 69, 108]) assert.equal(noteToMidi(midiToName(m)), m);
});

test("chord symbols expand to notes", () => {
  assert.deepEqual(chordNotes("Am"), [69, 72, 76]);
  assert.deepEqual(chordNotes("G7"), [67, 71, 74, 77]);
  assert.deepEqual(chordNotes("Cmaj7"), [60, 64, 67, 71]);
  assert.throws(() => chordNotes("X9"));
});

test("note strings handle lengths, rests, chords and repeats", () => {
  const { events, lengthBeats } = parseNotes("C4:2 - E4+G4 C4*2");
  assert.equal(lengthBeats, 6);
  assert.deepEqual(events.map(e => [e.beat, e.midi]), [[0, 60], [3, 64], [3, 67], [4, 60], [5, 60]]);
});

test("groups give every inner note the group length", () => {
  const { events, lengthBeats } = parseNotes("[C5 E5 G5]:0.25");
  assert.equal(lengthBeats, 0.75);
  assert.deepEqual(events.map(e => e.beat), [0, 0.25, 0.5]);
});

test("drum patterns place steps on sixteenths", () => {
  const { events, lengthBeats } = parseDrums("k...s...");
  assert.equal(lengthBeats, 2);
  assert.deepEqual(events.map(e => [e.beat, e.drum]), [[0, "k"], [1, "s"]]);
  assert.throws(() => parseDrums("k?"));
});

test("song builder compiles, loops and transposes", () => {
  const s = song({ bpm: 120 }).track("lead", "sine", "C4 E4").drums("kit", "k.......");
  s.loopTo(2);
  assert.equal(s.lengthBeats, 8);
  assert.equal(s.durationSeconds, 4);
  const before = s.compile().filter(e => e.instrument !== "drums").length;
  s.transpose(12);
  const midis = s.compile().filter(e => e.instrument !== "drums").map(e => e.midi);
  assert.equal(before, 8);
  assert.ok(midis.every(m => m === 72 || m === 76));
});

test("swing delays off-beat eighths", () => {
  const s = song({ bpm: 120, swing: 0.5 }).track("lead", "sine", "C4:0.5 E4:0.5");
  assert.equal(s.compile()[1].beat, 0.75);
});

test("text format parses headers, tracks and continuations", () => {
  const s = parseSongText("title: T\nbpm: 90\ntrack lead pluck: C4 E4\n  > G4\ndrums kit: k...s...");
  assert.equal(s.title, "T");
  assert.equal(s.bpm, 90);
  assert.equal(s.tracks[0].events.length, 3);
  assert.equal(s.tracks[1].instrument, "drums");
});

test("bundled examples parse and have sane info", () => {
  for (const f of ["morning", "arcade"]) {
    const s = parseSongText(readFileSync(new URL(`../examples/${f}.sn6`, import.meta.url), "utf8"));
    const info = s.info();
    assert.ok(info.totalNotes > 20, f);
    assert.ok(info.durationSeconds > 2, f);
    assert.ok(info.pitchRange, f);
  }
});

test("WAV render is a valid, non-silent 16-bit file", () => {
  const s = song({ bpm: 120 }).track("lead", "sine", "A4:2");
  const wav = renderWav(s, { sampleRate: 8000 });
  const text = (a, b) => String.fromCharCode(...wav.slice(a, b));
  assert.equal(text(0, 4), "RIFF");
  assert.equal(text(8, 12), "WAVE");
  assert.equal(text(36, 40), "data");
  const { pcm } = renderPcm(s, { sampleRate: 8000 });
  assert.ok(Math.max(...pcm.map(Math.abs)) > 0.05);
  assert.ok(pcm.every(v => v >= -1 && v <= 1));
});

test("drums render audible energy", () => {
  const s = song({ bpm: 120 }).drums("kit", "k.s.h.o.");
  const { pcm } = renderPcm(s, { sampleRate: 8000 });
  assert.ok(Math.max(...pcm.map(Math.abs)) > 0.1);
});

test("MIDI export has header, tempo and note messages", () => {
  const s = song({ bpm: 120 }).track("lead", "sine", "C4 E4").drums("kit", "k.......");
  const mid = encodeMidi(s);
  assert.equal(String.fromCharCode(...mid.slice(0, 4)), "MThd");
  assert.equal(mid[9], 1); // format 1
  assert.equal((mid[10] << 8) | mid[11], 3); // meta + 2 tracks
  assert.ok(mid.includes(0x90)); // note on
  assert.ok(mid.includes(0x99)); // drum channel note on
});

test("bad input fails loudly", () => {
  assert.throws(() => parseSongText("hello world"));
  assert.throws(() => song({ bpm: 0 }));
  assert.throws(() => parseNotes("C4:0"));
});
