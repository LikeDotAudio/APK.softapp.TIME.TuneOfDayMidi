# TIME.TuneOfDayMidi architecture

## Using it

Open `index.htm` (OS tile "Tune Of Day", or `python3 run.py` for a local server on :8000–8099).
Start a loop (4, 8 or 16 bars); drag the clock hands or change the date to get another tune.
**Lock** freezes the seed, shows the "Save & Recreate Vibe" text and downloads
`tune-of-day-settings-<timestamp>.json` (state plus MIDI status; `src/main.js:149`–`:184`). There
is no import, no `localStorage` and no network call. The MIDI panel enables Web MIDI and sets
output, channel, velocity and enable per part; Panic silences every channel.

## Files

| File | Role |
|---|---|
| `index.htm` | One `<div id="app">`, one module script (`src/main.js`) |
| `src/main.js` | `state`, seeding (`updateMusicStateFromTime`), derived block (`updateMusicTheory`), the playback loop (`processPlaybackEngine`, `playArpeggiator`), lock/export, minute tick |
| `src/layout.js` | Builds the whole DOM and the option lists `LISTS` |
| `src/clock.js` | `ClockController`: draggable SVG hands, AM/PM, digital readout, `onTimeChange` |
| `src/chords.js` | Chord formulas, modes, genre progressions, modulation; `computeChords(state)` |
| `src/arpeggiator.js` | `getArpStyles(date, minute)` |
| `src/sound.js`, `src/drums.js` | Web Audio voices and drums |
| `src/midiOut.js` | `MidiOutController`, `MIDI_PARTS` (47 parts), `GM_DRUM_NOTES`, panic |
| `src/tab*.js`, `src/settings*.js` | Matrix / keyboard / settings tabs; Chords, Drums, Arp, MIDI panels |
| `src/saveIt.js` | The text summary shown on lock |
| `src/style.js`, `src/style.css` | Styling and style dropdown sync |
| `run.py` | Local static server; aliases `/index.html` to `index.htm` |

## Data flow

```
date, hour, minute ──► updateMusicStateFromTime()  seeded settings on state
                              └─► updateMusicTheory()  computeChords → derived block
                                        └─► tabs / settings / saveIt refresh
Loop button ──► processPlaybackEngine()  per step:
                  chords, arps (playArpeggiator), bass, pads, drums
                  ├─► SoundEngine / DrumEngine   (Web Audio, AudioContext time)
                  └─► MidiOutController.playNote / playDrum
                        toPerformanceTime(audioTime) → MIDIOutput.send(note-on, note-off)
```

## MIDI parts

47 parts in seven layers — Chords 1–5, Lead 1–4, Arp 1–8, Bass 1–5, Bass Arp 1–5, Pad 1–5, Drum
kits 1–5 (kick, snare, hat). One channel per layer: Chords 1, Lead 2, Arp 3, Bass 4, Bass Arp 5,
Pad 6; in each melodic layer only the first part is enabled by default (`defaultEnabled`), so a
channel carries one voice. Program changes go only to enabled parts, and enabling a part sends its
program. Drums use GM keys 36/38/42, every kit is enabled on channel 10 (no program change on 10).
