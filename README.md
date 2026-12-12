# ThinkDiag OBD reader (Peugeot / VW)

Two front ends, same logic (ELM327 over Bluetooth LE + standard OBD-II + Peugeot/PSA UDS reads):

- `docs/index.html` + `docs/catalog.js` – Web Bluetooth page for Chrome on Android, live at https://anghel.github.io/thinkdiag-obd/. Peugeot/Citroën, VW group, Kia/Hyundai, BMW/MINI, Renault/Dacia and Ford: per-module read/clear and scan-all (Modules tab), live data with a multi-sensor graph, model catalogue with module reach and service functions (Service tab), readiness/freeze frame/fuel trim/cranking/acceleration tests (Tests tab), code explanations, analysis and CSV/JSON export (Report tab). Has a **Demo car** mode for every brand.
- `PLAN.md` – what is done and what comes next.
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

## Older Kia/Hyundai (Sorento BL and similar, about 2002–2010)

Choose the model in the **Service** tab first. The Modules tab then tries the airbag, ABS/ESP, 4WD,
immobiliser and body units over KWP2000 on the K-line (OBD pin 7), and **Find all modules** searches every
K-line address as well as CAN. Do it with the ignition on (engine running wakes the most units).

## Caveat

The ThinkDiag runs Launch firmware and may not answer ELM327 commands at all. If Connect fails,
use **Probe adapter** (web, Adapter log tab) or `probe` (CLI) and keep the log: it shows the
Bluetooth services and raw replies needed to add its protocol.
