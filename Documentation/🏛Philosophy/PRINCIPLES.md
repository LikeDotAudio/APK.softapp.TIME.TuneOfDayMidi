# TIME.TuneOfDayMidi principles

A generative music page seeded by the date and the clock: chords, leads, arpeggiators, bass, pads
and drums synthesised in Web Audio and mirrored to Web MIDI. Ecosystem rules are in the
monorepo's `Documentation/🏛Philosophy/` (*Soft Apps*); this page names what this app keeps.

## The rules it keeps

1. **The clock is the seed.** `state.date`, `state.hour`, `state.minute` are hashed into every
   seeded setting (genre, progression variant, loop length, hat groove, chord size, eight arps,
   kick and snare patterns) by `updateMusicStateFromTime()` (`src/main.js:314`). The same three
   values give the same settings.
2. **One plain state object, one writer of the derived block.** `state` is shared by reference;
   `updateMusicTheory()` (`src/main.js:389`) alone writes `derivedBpm`, `keyName`, `chords`, … from
   `computeChords()` (`src/chords.js`).
3. **The clock follows real time unless you take it.** A once-a-second check advances the seed when
   the system minute changes, unless a hand is being dragged or the tune is locked
   (`src/main.js:1015`).
4. **Synthesised, never sampled.** Voices are oscillators (`src/sound.js:60`); drums are
   oscillators and a generated noise buffer (`src/drums.js:28`). No audio file is loaded.
5. **MIDI is a mirror, never the source of sound.** With no device, no permission or no Web MIDI,
   `enable()` returns a status string and nothing fails (`src/midiOut.js` header). Access asks for
   no SysEx (`src/midiOut.js:197`). MIDI timestamps are converted from the audio clock through
   `getOutputTimestamp()` (`toPerformanceTime`, `src/midiOut.js:349`).
6. **Never leave a device with notes stuck on.** Each note-on is queued with its note-off; `panic()`
   clears queued events, sends explicit note-offs for tracked notes, then CC 123/120; it runs on
   `pagehide` (`src/main.js:1056`), disable, device change and part reassignment.
7. **Routing is not music.** MIDI routing lives in `src/settingsMidi.js` / `src/midiOut.js` and is
   not part of the seeded state.

## Where it breaks them

- **The same seed does not give the same performance.** `playArpeggiator()` uses `Math.random()`
  for rests in three rest modes, for the note picked from a chord and for a ±2.5 ms humanize
  (`src/main.js:525`, `:546`, `:551`, `:567`, `:575`). The settings are deterministic; the notes
  heard are not.
- **Enabling more parts of a layer stacks them on one channel.** Each melodic layer has its own
  channel and only its first part is on by default (`MIDI_PARTS`, `src/midiOut.js`, since
  2026-10-30); a second part enabled in the same layer plays on the same channel and its program
  change replaces the first one's voice until it is moved to a free channel.
- **Its site has never been published.** `.github/workflows/deploy.yml` is kept on purpose; until
  the FTP secrets exist it skips with a warning rather than failing (see
  [DELIVERY.md](../🌍Publishing/DELIVERY.md)).
