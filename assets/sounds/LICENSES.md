# Sound licences and provenance

All clips are built by `scripts/build-sounds.mjs`. Re-running it on the same sources writes
byte-identical files.

## Kenney "Interface Sounds" 1.0 (pencil, chime, pop)

- Author: Kenney (www.kenney.nl), created 2020-02-11.
- Licence: Creative Commons Zero (CC0 1.0), <http://creativecommons.org/publicdomain/zero/1.0/>.
  Free for personal, educational and commercial use; credit is not required but is given here.
- Source: <https://kenney.nl/assets/interface-sounds>
- Downloaded once, by a person, on 2026-12-12 (approved). Zip SHA-256:
  `f2193d072726d6758a5f7871b2dcc54dcce0d5c35c6f0a62f92549b327c81232`. The original `.ogg` files
  are not shipped (iOS AVFoundation does not play Ogg Vorbis).

| Set | Clip | Original file (`Audio/`) |
| --- | --- | --- |
| pencil | key | `scratch_003.ogg` |
| pencil | correct | `scratch_001.ogg` |
| pencil | timeup | `scratch_004.ogg` |
| chime | key | `select_001.ogg` |
| chime | correct | `glass_002.ogg` |
| chime | timeup | `bong_001.ogg` |
| pop | key | `pluck_001.ogg` |
| pop | correct | `drop_001.ogg` |
| pop | timeup | `drop_004.ogg` |

Processing, the same for every clip (`finish()` in the script):

1. Decode with macOS `afconvert` to mono, 16-bit, 22.05 kHz PCM.
2. Trim to at most 0.38 s.
3. Soften: one-pole low-pass at about 5 kHz.
4. Fade in over 4 ms and out over 80 ms (no clicks, no sharp edges).
5. Gain to a common RMS of about -24 dBFS, with the peak held under 0.4 (-8 dBFS), so the sets
   are even and quiet. The theme's `feedback.sound.volume` then scales playback.
6. Write as WAV.

## Generated clips (stone)

`stone/key.wav`, `stone/correct.wav` and `stone/timeup.wav` are generated, not recorded: soft
low knocks made of a damped sine (110 to 230 Hz) plus a short low-passed noise burst from a
seeded generator, then the same processing steps 3 to 6 above. Script: `scripts/build-sounds.mjs`
(`generateStone`). They contain no third-party material and are covered by the project's own
licence.

## Format and size

Mono 16-bit 22.05 kHz WAV, 12 clips, about 108 KB in total (budget 300 KB, PLAN §6.10).
