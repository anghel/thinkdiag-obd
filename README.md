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

Choose the model in the **Service** tab first. The Modules tab then tries the older units over KWP2000 on the
K-line, and **Find all modules** searches every K-line address as well as CAN. Do it with the ignition on
(engine running wakes the most units).

In ELM327 mode the ThinkDiag only uses the K-line on OBD pin 7. For the Sorento BL the module list uses the
addresses and pins from the official ThinkDiag Kia software (`kia_decode/`):

| Unit | K-line address | OBD pin |
|---|---|---|
| Engine | 12 (2.5 CRDi, 2.4, 3.5 V6) / 11 (3.3/3.8 V6, 2007+) | 7 |
| Gearbox (TCM) | 18 | 7 |
| 4WD / TOD, 2007+ | 19 | 7 |
| Immobiliser | engine unit's address | 7 |
| 4WD / TOD-Auto, 2002–2006 | 19 | 6, then 14 |
| ABS / ESP | 20 (2007+) / 28 (2002–2006) | 8 |
| Airbag | 58 | 12 |
| Body control, climate | 40, 98 | 12 |
| Power steering | E9 | 9, then 8 |
| TPMS | 60 | 8 |
| Fuel-fired heater | 01 | 12 (11 on 2004–2006) |

Units on pins other than 7 are shown as “not reachable” and skipped: the official app switches the
adapter's pin itself, which this app cannot do over ELM327.

## Caveat

The ThinkDiag runs Launch firmware and may not answer ELM327 commands at all. If Connect fails,
use **Probe adapter** (web, Adapter log tab) or `probe` (CLI) and keep the log: it shows the
Bluetooth services and raw replies needed to add its protocol.
