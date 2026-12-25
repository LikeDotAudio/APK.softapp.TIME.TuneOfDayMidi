# TIME.TuneOfDayMidi architecture

## Files

| File | Role |
| --- | --- |
| `index.htm` | One `<div id="app">` and one module script |
| `src/main.js` | `state`, seeding, derived block, lock and export, minute tick, chord bus, `describe()` |
| `src/playbackEngine.js` | The loop engine and arpeggiator scheduling |
| `src/arpPlayer.js` | Arpeggio playing with rests and humanize |
| `src/arpeggiator.js` | `getArpStyles(date, minute)` |
| `src/chords.js` | Chord formulas, modes, genre progressions |
| `src/sound.js`, `src/drums.js` | Web Audio voices and drums |
| `src/midiOut.js` | `MidiOutController`, `MIDI_PARTS`, panic |
| `src/layout.js` | Builds the whole DOM |
| `src/clock.js` | Draggable clock |
| `src/tab*.js`, `src/settings*.js` | Tabs and settings panels |
| `src/saveIt.js` | Text summary |
| `run.py` | Local static server |

## Data flow

```
date, hour, minute -> updateMusicStateFromTime() -> updateMusicTheory() -> tabs, panels
loop button -> playback engine, per step:
      chords, arps, bass, pads, drums
      -> Web Audio        (AudioContext time)
      -> MidiOut          (toPerformanceTime, note-on and note-off)
      -> chord bus        (APK.audio/Gui/Chords/TuneOfDay/Now)
```
