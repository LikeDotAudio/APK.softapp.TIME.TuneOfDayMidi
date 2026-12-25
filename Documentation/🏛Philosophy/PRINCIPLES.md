# TIME.TuneOfDayMidi principles

A generative music page seeded by the date and the clock, synthesised in Web Audio and mirrored to Web MIDI.

1. **The clock is the seed.** Date, hour and minute are hashed into every seeded setting by `updateMusicStateFromTime()` (`src/main.js:368`).
2. **One plain state object, one writer of the derived block.** `updateMusicTheory()` (`src/main.js:443`) alone writes tempo, key and chords from `computeChords()` (`src/chords.js`).
3. **The clock follows real time unless you take it.** A once-a-second check advances the seed unless a hand is dragged or the tune is locked (`src/main.js:565`).
4. **Synthesised, never sampled.** Voices and drums are oscillators and a generated noise buffer (`src/sound.js`, `src/drums.js:28`).
5. **MIDI is a mirror, never the source of sound.** With no device or no permission nothing fails; no SysEx is asked (`src/midiOut.js:200`).
6. **Never leave a device with notes stuck on.** Each note-on is queued with its note-off; `panic()` runs on page hide (`src/main.js:606`).
7. **Routing is not music.** MIDI routing lives in `src/settingsMidi.js` and `src/midiOut.js`, not in the seeded state.
8. **Chords are offered to the bench, never required.** The bus message is live and not retained; off the bench nothing is sent (`src/main.js:81`).

## Where it breaks them

- **The same seed does not give the same performance.** `playArpeggiator()` uses `Math.random()` for rests, for a picked note and for humanize (`src/arpPlayer.js:123`-`173`).
- **More parts of a layer share one channel** until you move one to a free channel.
- **The Arp 1 style select is not wired.** Its element is `arp-style-select`, but the event loop looks for `arp-style-1-select` (`src/style.js:122`), and `readControls` writes `arpStyle1Index` 0 (`:155`). Playback reads `arpStyle1Index` (`src/playbackEngine.js:148`, `:173`).

## IFC and this app

IFC (ISO 16739-1:2024, IFC4X3_ADD2) is the model interchange of the site. Tune Of Day saves no model of a building or system, only a snapshot of a composition, so it has no `.ifc` twin, by design. The BIM repository's model-page census (`DATABASE.server.BIM SRC/tools/ifc/editors_census.py --pages`, `NATIVE_BY_DESIGN`) holds the app to that reason.
