# 🔍 Architecture audit — TIME.TuneOfDayMidi (2026-10-30)

Audited against the APK.audio multi-repo architecture standard: coupling, boundaries, duplication, contracts.
← [Audits](INDEX.md) · Improvements: [🛣Roadmap/IMPROVEMENTS.md](../%F0%9F%9B%A3Roadmap/IMPROVEMENTS.md)

## Bounded context
A generative music instrument seeded by date and clock time: Web Audio synthesis (chords, arps, bass, pad, drums) mirrored to Web MIDI per part. Plain ES modules, ~4,200 lines in 19 files, no build, no dependencies; `run.py` local server; FTPS deploy to tuneofday.like.audio. Sampled: all of `src/` by inventory, `main.js`, `midiOut.js`, `tabSettings.js`, `settingsArpGeneric.js` (Arp 1/2 copies since removed), `saveIt.js`, `.github/workflows/deploy.yml`, `display.json`, `run.py`.

## Context map
| Talks to | How (topic / endpoint / file / import) | Relationship |
|---|---|---|
| OS shell launcher | `display.json` (`topic: APK.audio/Gui/Softapps/TIME/TuneOfDay`, `feeds: []`) | Conformist |
| Browser Web Audio / Web MIDI | `src/sound.js`, `src/drums.js`; `src/midiOut.js` (`requestMIDIAccess` at `:200`) | Adapter (midiOut) |
| tuneofday.like.audio | `.github/workflows/deploy.yml` FTPS (SamKirkland action pinned by SHA) | Delivery |
| Bus | none — README: "it publishes nothing on the bus" | — |

## Scorecard
| Category | Score (0–3) | Finding |
|---|---|---|
| Coupling & Cohesion | 3 | No reference outside the repo; no shared state; no bus coupling. |
| Boundary Integrity | 3 | Web MIDI fully behind `MidiOutController` with a late-bound `AudioContext` accessor; audio engines are separate modules. |
| Duplication Control | 3 | One `SettingsArpGeneric` serves Arp 1–8. |
| Testing & Contracts | 2 | `npm test` pins the seeded engine; the deploy skips cleanly without secrets; the web smoke exists but the site has never been published (secrets — needs owner). |
| Change management | 2 | Action pinned to a commit SHA; no app version string; manifest declares no inert topic. |

Score key: 3 meets the standard · 2 minor gaps · 1 significant gaps · 0 absent / violated.

Delivered items are recorded in [🌍Publishing/DELIVERY.md](../%F0%9F%8C%8DPublishing/DELIVERY.md) ("Delivered from the 2026-10-30 audit").

## Findings
1. **Good — MIDI behind one adapter.** `src/midiOut.js` owns `MIDI_PARTS` as "the source of truth", output selection, channel mapping, scheduling against `AudioContext` output timestamps and panic; `main.js` passes the context late-bound.
2. **Good — supply-chain care in deploy.** `.github/workflows/deploy.yml` pins `FTP-Deploy-Action` to a SHA because it receives credentials, uses `concurrency` without cancel, documents why `security: loose` is set, and now gates on the secrets being present.
3. **Needs owner — FTP secrets.** `FTP_SERVER` / `FTP_USERNAME` / `FTP_PASSWORD` are not set, so tuneofday.like.audio has never been published; the workflow skips with a warning until they are. Setting secrets is the owner's.
