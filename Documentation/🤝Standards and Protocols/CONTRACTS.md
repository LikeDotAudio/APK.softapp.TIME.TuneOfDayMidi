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

`.apk.deploy.ini`: FTPS mirror to `tuneofday.like.audio`; secrets by name from `~/.apk.secrets.env` (`FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD`, `FTP_SERVER_DIR`). `verify_tls = false`.
