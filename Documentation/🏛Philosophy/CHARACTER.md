# TIME.TuneOfDayMidi character

**What it cares about:** a clock that can be played. The hands are a musical instrument.

## Voice

The interface speaks in studio words: "Engage Engine", "Vibe Filter", "Night (Chill Mode)", "Arrangement FX", "Normal Loop Running", "Save & Recreate Vibe". The footer says "Designed by" and the author, and shows "B3 Organ & Wurli Modeling Active".

Comments are precise where hardware can suffer: "some hardware ignores the CCs" (`src/midiOut.js:51`), so explicit note-offs go first.

One comment keeps the history of a failure: "Every arpeggiator engine (they were arpEngine1/arpEngine2 once; those names no longer exist, and the throw stopped every loop button before it started)." (`src/playbackEngine.js:293`).

## Odd choices

- Six genres: pop, rock, country, rap, blues and lo-fi.
- Eight arpeggiators and 47 MIDI parts in one page with no framework.
- Arp 1 keeps legacy names, and that legacy costs it a working style select.
- The whole interface is built by `src/layout.js` into one empty `div`.

## Scars

The large main file was split (ROAD-3769) into the playback engine and the arpeggiator. A renamed engine variable once stopped every loop button.
