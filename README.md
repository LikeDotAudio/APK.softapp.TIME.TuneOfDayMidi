# TIME.TuneOfDayMidi

> 🎼 **Tune Of Day** — a generative music engine seeded by the date and the time on the clock. Chords, leads, arpeggiators, bass, pads and drums are synthesised live in Web Audio (no samples) and mirrored to Web MIDI with a channel chosen per part. Move the clock hands and the tune changes.

---

## 🧩 Architectural Role
* **Family**: TIME (time, scheduling and sync)
* **Category**: Utilities / Instruments (`display.json` `group` / `subGroup`)
* **Pipeline Stage**: none (`display.json` `stage: null`) — a standalone instrument; on the bench it offers each chord on the bus

---

## ⚙️ Repository Overview
A standalone Git repository, mounted as a submodule at `PODS/POD.THIN/Softapps/TIME/TIME.TuneOfDayMidi` in the APK.audio monorepo. Plain ES modules, no build step and no dependencies.

`index.htm` is one `<div id="app">` and one module script; `src/layout.js` builds every element of the interface.

| File | What it does |
|---|---|
| `src/main.js` | The state coordinator: owns `state`, `regenerate()`, the minute tick, the lock/export |
| `src/clock.js` | The SVG clock: drag the hour/minute hands, AM/PM, digital readout |
| `src/chords.js` | Theory: chord formulas, scale modes, genre progression profiles, key modulation |
| `src/arpeggiator.js` | Arpeggio patterns seeded from the date and the minute |
| `src/sound.js` | Web Audio synth voices |
| `src/drums.js` | Synthesised kick, snare, hi-hat |
| `src/midiOut.js` | Web MIDI out. `MIDI_PARTS` lists 47 parts — Chords 1–5, Lead 1–4, Arp 1–8, Bass 1–5, Bass Arp 1–5, Pad 1–5, and kick/snare/hat for Drum kits 1–5 — each with a default channel (one per layer: Chords 1, Lead 2, Arp 3, Bass 4, Bass Arp 5, Pad 6, only the first part of each melodic layer enabled by default; every drum kit on 10) and GM program; per-part enable, output, channel, velocity; panic |
| `src/layout.js` | Builds the DOM and the option lists (`LISTS`) |
| `src/tabMatrix.js`, `src/tabKeyboard.js`, `src/tabSettings.js` | The tabs |
| `src/settings*.js` | Settings panels: Chords, Drums, every Arp 1–8 (`settingsArpGeneric.js`, one class; Arp 1 keeps its legacy `arp-style-select` / `arpStyleIndex` names), MIDI |
| `src/saveIt.js` | "Save & Recreate Vibe" — a copyable text summary of the current settings |
| `src/style.js`, `src/style.css` | Styling |
| `run.py` | Local static server |
| `.apk.deploy.ini` | FTPS publish to `tuneofday.like.audio` (see the note under Usage) |

### Inputs and outputs
* **Seed**: `state.date`, `state.hour`, `state.minute`. With the clock unlocked, the hands follow the system clock, advancing once a minute.
* **Audio**: Web Audio, in the page. **MIDI**: Web MIDI (`navigator.requestMIDIAccess({ sysex: false })`), only after you enable it in the MIDI panel.
* **Export**: locking the tune downloads `tune-of-day-settings-<timestamp>.json` (the state plus MIDI status). There is no import and no `localStorage`. On the bench, each chord is published on `APK.audio/Gui/Chords/TuneOfDay/Now`.

---

## 🚀 Usage & Integration
* **Web Portal Entry**: `index.htm` — the OS shell tile "Tune Of Day" (`display.json`; publishes the current chord, subscribes to nothing)
* **Remote Repository**: https://github.com/LikeDotAudio/APK.softapp.TIME.TuneOfDayMidi.git

```bash
python3 run.py      # serves this folder on http://localhost:8000 (next free port up to 8099) and opens a browser
```
Any static server works; the page must be served over HTTP for ES modules.

```bash
npm test        # node unit tests of the seeded engine and MIDI out (tests/*.test.js) — no install
npm run smoke   # GET tuneofday.like.audio and one module it loads (network; SITE= to point elsewhere)
```

> The site ships through `.apk.deploy.ini`, read by `.apk.scripts/deploy_all.py` in the APK.audio checkout (FTPS). It replaced the GitHub Actions workflow on 2026-10-31.

---

## 🏛 Philosophy

* **The clock is the seed.** The same date, hour and minute always give the same tune; only the handlers in `src/main.js` may write those three, and only `regenerate()` writes the derived block (`derivedBpm`, `keyName`, `chords`, …) (`src/main.js` header).
* **One plain state object, no framework.** `state` is shared by reference; panels own their own keys and call back through `regenerate()` (`src/main.js`).
* **Synthesised, never sampled.** Every voice and drum is built from Web Audio nodes (`src/sound.js`, `src/drums.js`).
* **Routing is not music.** MIDI routing lives in its own panel and controller and is not part of the seeded state (`src/settingsMidi.js`, `src/midiOut.js`).
* **Never leave a device with notes stuck on.** `pagehide` sends a MIDI panic (`src/main.js`).
* **Accessibility is declared where the DOM is generated.** With no static markup, `src/layout.js` is the whole accessible surface, so labels and roles are written there (`src/layout.js` header).

---

## 📚 Wiki
The depth lives in the wiki: [Documentation/README.md](Documentation/README.md) — principles, architecture, delivery.

## 🛣 Plans
Plans live only in the monorepo roadmap: `Documentation/🛣Roadmap/roadmap.htm`.

**Documentation:** [Manual](Documentation/%F0%9F%A7%A9Manual%20and%20Artifacts/MANUAL.md) · [Contracts](Documentation/%F0%9F%A4%9DStandards%20and%20Protocols/CONTRACTS.md) · [Character](Documentation/%F0%9F%8F%9BPhilosophy/CHARACTER.md) · [Ideas](Documentation/%F0%9F%92%A1Notes%20and%20Ideas/DEVELOPMENT-IDEAS.md)

<!-- wiki:smoke -->
**Smoke test** — ✅ PASS 2/2 since 2026-11-12 00:40 EST — [results](Documentation/%F0%9F%A7%A9Manual%20and%20Artifacts/SMOKE.md)
<!-- /wiki:smoke -->
