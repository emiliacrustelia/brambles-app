Short, soft, licensed sound sets (pencil, stone, chime, pop), from Increment 3 (§6.10).

Layout: `<set>/key.wav`, `<set>/correct.wav`, `<set>/timeup.wav`; mono 16-bit 22.05 kHz, each
under 0.4 s, under 300 KB in total. Pencil, chime and pop come from the CC0 Kenney Interface
Sounds pack; stone is generated. Provenance and processing: `LICENSES.md`. Rebuild with
`node scripts/build-sounds.mjs <unpacked Kenney Audio folder>` (macOS `afconvert`).

The adapter is `src/platform/sound.ts`. There is no clip for a wrong answer, and none for NPC
events: the app never plays one.
