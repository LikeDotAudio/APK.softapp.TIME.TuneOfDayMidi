# TIME.TuneOfDayMidi delivery

Plain ES modules and CSS; no build, no dependencies, no tests.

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
  input), excluding `.git*`, `.github`, `node_modules`, `run.py` and `README.md`. **It has never
  succeeded:** the repository has no `FTP_SERVER` / `FTP_USERNAME` / `FTP_PASSWORD` secrets, so all
  six runs since 2026-09-14 failed with "Input required and not supplied: server". The owner keeps
  the workflow (2026-10-30): it publishes on the first push after the three secrets are set, and
  `.apk.scripts/deploy_all.py` reports it red until then.
- **Local:** `python3 run.py` serves the folder and opens a browser.
- **Not automated:** any test (there are none), the site going live (blocked on secrets).
- **Smoke:** [SMOKE.md](../🧩Manual%20and%20Artifacts/SMOKE.md), written by `.apk.scripts/smoke.py`.
