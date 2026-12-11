# ThinkDiag OBD reader (Peugeot / VW)

Two front ends, same logic (ELM327 over Bluetooth LE + standard OBD-II + Peugeot/PSA UDS reads):

- `docs/index.html` – Web Bluetooth page for Chrome on Android, live at https://anghel.github.io/thinkdiag-obd/. Peugeot/Citroën and VW group, per-module read/clear and scan-all (Modules tab), code explanations, analysis and CSV/JSON export (Report tab). Has a **Demo car** mode.
- `thinkdiag_obd/` – Python CLI for Windows (`bleak` BLE, or `--port COMx`).

## Phone (Android Chrome)

Open https://anghel.github.io/thinkdiag-obd/ in Chrome, tap **Connect ThinkDiag**, pick the device.
(Web Bluetooth needs https; GitHub Pages serves it from `docs/`.)

Close the ThinkDiag app first – the dongle accepts one Bluetooth connection at a time.

## PC

```
.venv\Scripts\python -m thinkdiag_obd info --sim     # try without a car
.venv\Scripts\python -m thinkdiag_obd scan
.venv\Scripts\python -m thinkdiag_obd live | dtc | clear | psa --module engine | probe
```

## Caveat

The ThinkDiag runs Launch firmware and may not answer ELM327 commands at all. If Connect fails,
use **Probe adapter** (web, Adapter log tab) or `probe` (CLI) and keep the log: it shows the
Bluetooth services and raw replies needed to add its protocol.
