# TIME.TuneOfDayMidi delivery

Plain ES modules and CSS; no build, no dependencies. `npm test` runs node unit tests of the seeded
engine; `npm run smoke` GETs the public site.

- **Repository:** https://github.com/LikeDotAudio/APK.softapp.TIME.TuneOfDayMidi, a submodule of
  APK.audio at `PODS/POD.THIN/Softapps/TIME/TIME.TuneOfDayMidi`.
- **Inside APK.audio:** `PODS/POD.THIN/WEB.Frontend-Assets/Docker/Dockerfile` copies
  `PODS/POD.THIN/Softapps` to `/srv/www/Softapps` (linked as `/srv/www/APK:Softapps`); the
  Storage-Portal (:8080) proxies `/APK:Softapps/` to it. The page lands at
  `/APK:Softapps/TIME/TIME.TuneOfDayMidi/index.htm`, opened by the OS launcher through
  `display.json` (`entry: index.htm`). After an edit: `up-stack.sh WEB.Frontend-Assets`
  (`PODS/POD.manager/MANAGER.Docktor/K8/up-stack.sh`), commit here, bump the pointer in APK.audio.
- **Public site:** `.github/workflows/deploy.yml` uploads the repository over FTPS to
  `tuneofday.like.audio` on every push to `main` (and on `workflow_dispatch`, with a `dry_run`
  input), excluding `.git*`, `.github`, `node_modules`, `run.py`, `README.md`, `package.json`,
  `Documentation/` and `tests/`. **It has never published:** the repository has no `FTP_SERVER` /
  `FTP_USERNAME` / `FTP_PASSWORD` secrets (six runs 2026-09-14 → 2026-10-30 failed on them). The
  owner keeps the workflow (2026-10-30); since the audit its `gate` step finds the secrets missing,
  emits a "Deploy skipped" warning naming them and the run passes without uploading. It publishes
  on the first push after the three secrets are set.
- **Local:** `python3 run.py` serves the folder and opens a browser.
- **Not automated:** CI tests (`npm test` is local, by design), the site going live (blocked on
  secrets — Needs owner).
- **Smoke:** [SMOKE.md](../🧩Manual%20and%20Artifacts/SMOKE.md), written by `.apk.scripts/smoke.py`.

## Delivered from the 2026-10-30 audit

Part of the APK:OS shell (the "Tune Of Day" tile, Utilities · Instruments) and published standalone to tuneofday.like.audio.

- **Engine unit tests + web smoke** — `tests/engine.test.js` (8 node tests, no build): same date+time ⇒ same chords; a different minute changes them; vibe/tempo by hour; key = (hour+minute) mod 12 with picked key/offset; every genre × flavour gives 4/8/16-chord loops of valid MIDI notes; inversions; `cleanDissonance` leaves no semitone; arp styles deterministic and minute-shifted. `tests/midiOut.test.js` (2 node tests, fake Web MIDI): `enable()` sends each enabled part's program change exactly once, and with no output sends nothing and says so. `npm test` passes (10 tests). `tests/web-smoke.mjs` (`npm run smoke`) GETs the page and `src/chords.js` from tuneofday.like.audio — added, not run here (no external requests from this session); the site has never been published (secrets), so it is expected to fail until the owner sets them.
- **Arp 1 / Arp 2 deduplicated** — `settingsArp1.js` and `settingsArp2.js` removed; `tabSettings.js` builds all eight panels from `ARP_CONFIGS` with `SettingsArpGeneric`, which takes Arp 1's legacy `arp-style-select` / `arpStyleIndex` names as options so `main.js`, `style.js` and `saveIt.js` are unchanged. Verified: `npm test`; module graph imports.
- **Deploy no longer permanently red** — `.github/workflows/deploy.yml` gains a `gate` step: with any FTP secret missing it warns "Deploy skipped" naming them and passes without uploading; with all three it publishes as before. `Documentation/**`, `tests/**` and `package.json` added to `exclude`, so the wiki is not published. Secrets themselves: Needs owner. Verified: YAML parses; not run on GitHub from here.
- **Inert manifest topic dropped** — `display.json` no longer declares `APK.audio/Gui/Softapps/TIME/TuneOfDay`, which nothing published or subscribed.

### From the SDK/contracts audit (LOOSE-sdk-time-tuneofdaymidi)

- **WS-03 No declared topic the app never publishes** — delivered above (`topic` removed from `display.json`; the OS defaults it).

## Delivered 2026-11-11 – 2026-11-12

From this repository's own commits (the commit message is the record):

- vendor: apk-contracts web bundle refreshed from contracts/generated/web (report.ts: LogLine + ProblemRecord, System/Problems family) (`0713387`)
- vendor/apk-softapp: re-vendored — every problem card is reported through the SDK (ROAD-3695 step 2) (`c1380e3`)
- vendor: apk-contracts web bundle refreshed from contracts/generated/web (five report codes, ROAD-3695; unit-gate, ROAD-3684) (`2c8a2f6`)
- Each chord on the bus (Gui/Chords/TuneOfDay/Now) for the Guitar Chord Tab Maker; the loop buttons start again (toggleEngine called arpEngine1/arpEngine2, gone since the eight-engine map, and threw) (`a509bb8`)
- re-vendor apk-contracts web bundle: contracts 2.4.0 retires APK.audio/Tests/{suite} (ROAD-3729) (`1d154ad`)
- wiki: lanes, README and smoke result refreshed (wiki.py + smoke.py) (`3b3e0ea`)
- docs(smoke): pass — results in the wiki (`2a980e9`)
- vendor: apk-contracts re-vendored (contracts gained the youtube_audio problem codes, root f013ba68a) (`6732a31`)
- vendor/apk-contracts: refresh to contracts/generated/web after ROAD-3759 (contracts split; CHAT_TOPIC origin note) (`9c51e61`)
- vendor: apk-softapp / apk-table re-joined from their parts (one GENERATED banner line; ROAD-3762) (`347c5b1`)
- ROAD-3769: TuneOfDayMidi main.js split — the playback engine and the arpeggiator to modules (`f9ca2a3`)

## Releases
- **Released `2.0.0`, tag `v2.0.0`** (2026-11-01, ROAD-3452, the owner's V2) — no SDK pin; every manifest says 2.0.0; GitHub release `v2.0.0`.
