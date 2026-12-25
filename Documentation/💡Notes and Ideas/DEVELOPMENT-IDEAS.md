# TIME.TuneOfDayMidi development ideas

These are ideas visible in the code and history. Planned work lives only in the root `roadmap.htm`.

- **Deterministic settings, live performance.** The seed fixes the composition; randomness fixes nothing. A seeded random source would make a performance repeatable if wanted.
- **The clock as a shared composer.** Publishing each chord on the bus lets other apps follow the music (the chord tab app already does).
- **One part, one channel.** The per-layer channel plan is a default that a General MIDI device understands; the panel lets an owner spread parts.
- **Small modules.** ROAD-3769 began the split of the main file; the arpeggiator and the engine are now separate.
