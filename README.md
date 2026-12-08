# SN-6

**Write a song in a few lines. Play it in the browser. Export WAV or MIDI.**

SN-6 is a zero-dependency music toolkit for Node.js and the browser. A song
is plain text — notes, chord symbols and drum patterns — or a few lines of
JavaScript. The same core compiles it to note events, plays it live with
Web Audio, renders it offline to a 16-bit WAV file, and exports a Standard
MIDI File for any DAW.

```text
title: Morning Loop
bpm: 104

track chords pad: Am:4 F:4 C:4 G:4
track melody pluck: [E5 C5 A4 C5]:0.5 [F5 E5 C5 A4]:0.5
track bass bass: A2:2 E2:2 F2:2 C3:2
drums kit: k...s...k..hs.h.
```

## Quick start

No install step and no dependencies. Clone, then:

```bash
node bin/sn6.js serve                 # live-coding studio at http://localhost:4173
node bin/sn6.js info examples/morning.sn6
node bin/sn6.js render examples/morning.sn6 morning.wav
node bin/sn6.js midi examples/arcade.sn6 arcade.mid
node --test                           # 14 tests
```

Requires Node.js 18+ for the CLI. The web studio is plain HTML/JS modules.

## The notation

| Token | Meaning |
|---|---|
| `C4` `F#3` `Bb2` | a note, 1 beat |
| `C4:2` `E4:0.5` | explicit length in beats |
| `C4+E4+G4` | a chord, note by note |
| `Am` `F` `G7` `Cmaj7` | a chord symbol (maj, m, dim, aug, sus2/4, 6, m6, 7, maj7, m7, add9) |
| `-` / `-:2` | a rest |
| `C4*4` | repeat a token |
| `[C5 E5 G5]:0.25` | a group; each note inside gets that length |

Drum tracks use one character per sixteenth-note step:
`k` kick, `s` snare, `h` closed hat, `o` open hat, `c` clap, `.` rest.
Spaces and `|` are ignored, so `k...s...` and `k... s...` are the same.

Song files (`.sn6`) start with `title:`, `bpm:` and optional `swing:`
(0–1, delays off-beat eighths), then `track <name> <instrument>:` and
`drums <name>:` lines. Long tracks continue on lines starting with `>`.
`#` starts a comment.

Instruments: `sine`, `triangle`, `square`, `saw`, `pluck`, `pad`, `bass`,
plus synthesized `drums`. All synthesis is built in — no samples, no assets.

## JavaScript API

```js
import { song } from "./src/song.js";
import { renderWav, encodeMidi } from "./src/render.js";

const s = song({ title: "Loop", bpm: 120, swing: 0.1 })
  .track("chords", "pad", "Am:4 F:4 C:4 G:4")
  .track("lead", "pluck", "[E5 C5 A4 C5]:0.5 [F5 E5 C5 A4]:0.5")
  .drums("kit", "k...s...k..hs.h.")
  .loopTo(4);            // repeat tracks to 4 bars

s.info();                // tracks, length, duration, pitch range
s.transpose(2);          // pitched tracks only; drums stay put
renderWav(s);            // Uint8Array, 16-bit PCM WAV
encodeMidi(s);           // Uint8Array, format-1 MIDI, drums on channel 10
```

## Web studio

`node bin/sn6.js serve` opens an editor with a live piano-roll, Web Audio
playback with a moving playhead, WAV/MIDI download, and the bundled
examples. Edits re-parse instantly and errors are shown inline.

## Honest limits

- Synthesis is simple oscillator/noise modelling — great for loops, game
  jingles and sketches, not a replacement for sampled instruments.
- WAV export is mono 16-bit PCM. MIDI export carries notes and tempo only
  (no program changes or pitch bend).
- One tempo and one swing value per song; no time-signature changes.
- Playback needs a user click first (browser autoplay rules).

## Layout

```text
src/song.js     notation parser, chord symbols, Song builder, .sn6 format
src/render.js   WAV synthesis/encoding, MIDI encoding
bin/sn6.js      CLI: info / render / midi / serve
web/index.html  live-coding studio (piano-roll + Web Audio)
examples/       morning.sn6, arcade.sn6
test/           node --test suite (14 tests)
SKILL.md        instructions for AI coding agents
```

Inspired by [DominikScholz/walzer](https://github.com/DominikScholz/walzer)
— the idea of writing songs in a few lines of code. SN-6 is an original
implementation; no code or assets were copied.

MIT licensed. See [LICENSE](LICENSE) and [CHANGELOG.md](CHANGELOG.md).
