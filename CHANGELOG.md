# Changelog

## 1.0.0 — 2026-12-08

- Note/chord/drum notation parser with lengths, rests, repeats and groups.
- Chord symbols: maj, m, dim, aug, sus2, sus4, 6, m6, 7, maj7, m7, add9.
- `.sn6` text song format and a JavaScript `song()` builder with
  `loopTo()`, `transpose()`, swing and `info()`.
- Offline synthesis to mono 16-bit WAV (8 instruments + synthesized drums).
- Standard MIDI File export (format 1, drums on channel 10).
- CLI: `info`, `render`, `midi`, `serve`.
- Web studio with live piano-roll, Web Audio playback and WAV/MIDI download.
- Two example songs and a 14-test suite, zero dependencies.
