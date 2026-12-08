---
name: sn-6
description: Compose short songs/loops as text or JS with SN-6, then render WAV or export MIDI. Use when a user wants game music, a jingle, a ringtone-style loop, or a quick musical sketch without a DAW.
---

# SN-6 for AI agents

Write a `.sn6` file, verify it, then render it:

```text
title: Boss Loop
bpm: 140

track chords pad: Dm:4 Bb:4 F:4 A:4
track lead square: [D5 F5 A5 D6]:0.25 [C6 A5 F5 A5]:0.25
track bass bass: D2:2 A2:2 Bb2:2 F2:2
drums kit: k.h.s.h.k.h.s.ho
```

```bash
node bin/sn6.js info song.sn6        # check tracks, length, pitch range
node bin/sn6.js render song.sn6 song.wav
node bin/sn6.js midi song.sn6 song.mid
```

Rules that keep songs musical:

- Keep every track the same total beats (or use `.loopTo(bars)` in JS).
- Chord symbols (`Am`, `G7`, `Cmaj7`) voice in root position at octave 4;
  write explicit notes (`A3+E4+C5`) when you need a specific voicing.
- Drum steps are sixteenths: 16 steps = 1 bar of 4/4.
- Lengths are in beats: `:0.25` sixteenth, `:0.5` eighth, `:2` half note.
- Match the melody notes to the chord of the moment; check with `info`
  that the pitch range is sane before rendering.
- Synthesis is simple by design. Do not promise sampled-instrument realism.
