# TIME.TuneOfDayMidi contracts

## MQTT (only on the bench, through `APKBus`)

| Topic | Direction | Retained | Payload |
| --- | --- | --- | --- |
| `APK.audio/Gui/Chords/TuneOfDay/Now` (from `Topics.gui.topic(['Chords','TuneOfDay','Now'])`) | publish | no | `name`, `notes` (MIDI numbers), `step`, `steps`, `key`, `bpm` |

`src/main.js:84`-`104`; client id `tune-of-day-<random>` (`:91`). `index.htm` loads `/FrontEnd/shared/apk-bus.js`; with no bus, nothing is sent. The Guitar Chord Tab app (`AUDIO/AUDIO.GuitarChordTab/app.js`) reads it.

## MIDI output

- Web MIDI, `requestMIDIAccess({ sysex: false })` (`src/midiOut.js:200`).
- 47 parts in `MIDI_PARTS`; one channel per layer: Chords 1, Lead 2, Arp 3, Bass 4, Bass Arp 5, Pad 6, drums 10 (GM keys 36, 38, 42) (`src/midiOut.js:9`-`23`, `:126`-`130`).
- Audio time is converted to MIDI time by `toPerformanceTime` (`:346`).
- `panic()` sends note-offs, then CC 123 and CC 120 (`:476`); it also runs on `pagehide` (`src/main.js:606`).

## File format (download only)

`tune-of-day-settings-<timestamp>.json` = `{ timestamp, locked: true, state, midiStatus }` (`src/main.js:224`-`231`). The `.ifc` twin does not exist by design (see PRINCIPLES).

## App describe() (`src/main.js:55`-`80`)

Name "Tune Of Day". Inputs: seed (clock hands and date), style settings. Outputs: sound (audio), MIDI, "Chord now" (bus), settings file, recreation text. Controls: Engage, clock hands, lock, 4/8/16 bars, tabs, Enable MIDI / Panic, SAVE SETTINGS.

## Commands

| Command | Effect |
| --- | --- |
| `python3 run.py` | local static server, port 8000 to 8099, binds all interfaces |
| `npm test` | node unit tests of engine and MIDI out |
| `npm run smoke` | fetch the live site |

## Publication

`.apk.deploy.ini` section `[deploy]` (read by the root `.apk.scripts/deploy_all.py`): `site` `tuneofday.like.audio`, `local_dir` `.`, `server_dir` `./`, `verify_tls = false`, `exclude` (`**/.github/**`, `run.py`, `README.md`, `package.json`, `.apk.deploy.ini`, `Documentation/**`, `tests/**`). `env` maps the names `FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD`, `FTP_SERVER_DIR` to the slots `TUNEOFDAY_FTP_SERVER`, `TUNEOFDAY_FTP_USERNAME`, `TUNEOFDAY_FTP_PASSWORD`, `TUNEOFDAY_FTP_SERVER_DIR` in `~/.apk.secrets.env` (`.apk.deploy.ini:8`-`25`).

## Bus payload and connection

`name` is a chord name or null, `notes` an array, `step` from 0, `steps` the loop length, `key` text or null, `bpm` a number; one message per step, not retained (`src/main.js:95`-`103`, `src/playbackEngine.js:55`). The page connects only when `window.APKSoftapp.bus`, `window.APKContracts` and `window.APKBus` all exist (`src/main.js:84`-`91`).

## Seeded state (what the settings file holds)

| Contract | Kept at |
| --- | --- |
| Seed: `date` `YYYY-MM-DD`, `hour` 0-23, `minute` 0-59; genre, variant, loop length, hat, chord size and voicing, all eight arpeggiators and drum patterns follow from them | `src/main.js:368`-`440` |
| Genres `pop, rock, country, rap, blues, lofi`; `rap` and `lofi` use the minor scale | `src/main.js:384`, `src/chords.js:325`-`328` |
| Tempo: hours 3-11 give 65 BPM, 12-17 give 126, else 80; a picked vibe `morning`, `afternoon`, `night` overrides | `src/chords.js:297`-`323` |
| Arp keys `arp<N>Voicing, Mode, Pattern, Rest, Latch, Gate, Swing, NoteCount` for N 1-8; Arp 1 keeps the style key `arpStyleIndex` for its select | `src/main.js:169`-`176`, `src/tabSettings.js:80` |
| Allowed values of every picker | `src/layout.js:24`-`127` (`LISTS`) |

## Exported module API

| Module | Exports |
| --- | --- |
| `src/chords.js` | `KEYS, CHORD_FORMULAS, CHORD_PROFILES, MODULATION_SEQUENCE, PROGRESSION_VARIANTS, getChordInversion, constructChord, getAbsoluteChordName, cleanDissonance, computeChords(state)` returning `derivedBpm, vibe, scaleMode, activeKeyIndex, keyName, loop4, loop8, loop16` (each `chords, names, preciseChords`) |
| `src/arpeggiator.js` | `getArpStyles(date, minute)` returns 6 `{name, pattern}` |
| `src/midiOut.js` | `MIDI_PARTS, GM_DRUM_NOTES, MidiOutController` (`enable, disable, listOutputs, setOutput, setPartOutput, setPartChannel, setPartEnabled, setPartVelocity, setSendProgramChanges, getStatus, playNote, playDrum, panic`) |
| Others | `ClockController, SoundEngine, DrumEngine, StyleController, MUSIC_MATHEMATICS, TabMatrix, TabKeyboard, TabSettings, ARP_CONFIGS, SaveItController, Settings{Chords,Drums,Midi,ArpGeneric}, buildLayout, LISTS, createPlayArpeggiator, createPlaybackEngine` |

## MIDI rules

- Part channel 1-16, velocity 1-127 (default 100); a part output is `default`, `all` or a device id (`src/midiOut.js:162`-`168`, `:297`-`321`).
- Notes outside 0-127 are dropped; a note is at least 10 ms; no program change is sent on channel 10 (`src/midiOut.js:418`-`424`, `:448`).
- MIDI needs a secure context (https or localhost) (`src/midiOut.js:183`-`197`).

## Page, keys and environment

- `index.htm` loads `vendor/apk-contracts/apk-contracts.global.js`, `/FrontEnd/shared/apk-bus.js`, `vendor/apk-softapp/apk-softapp.js`, `src/main.js` (`index.htm:16`-`23`).
- Enter or Space on the title shows or hides the settings panel (`src/main.js:549`-`555`).
- `SITE=<url>` changes the target of `npm run smoke` (default `https://tuneofday.like.audio/`) (`tests/web-smoke.mjs:6`).
- `run.py` also answers `/index.html` with `index.htm` (`run.py:18`-`22`).
- No `localStorage` and no import of the settings file.

## Audit coverage

Line-by-line audit. Read: `README.md`, `.apk.deploy.ini`, `.gitignore`, `display.json`, `index.htm`, `package.json`, `run.py`, all 18 files in `src/`, `tests/engine.test.js`, `tests/midiOut.test.js`, `tests/web-smoke.mjs`. In the dump, blank lines and lines with only brackets or closing tags were left out. Not read: `vendor/` (copies).
