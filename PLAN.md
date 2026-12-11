# ThinkDiag OBD reader: plan

Goal: a free, phone-based diagnostic tool for the ThinkDiag TKD01 that covers the brands we
actually drive (VW group, Peugeot/Citroën, Kia/Hyundai, BMW/MINI, Renault/Dacia, Ford). It should do what
good workshop scanners do, but only where it can be done safely with the adapter in ELM327 mode.

Live app: https://anghel.github.io/thinkdiag-obd/ (served from `docs/`, updates about a minute after a push).

## What the adapter can and cannot reach

The app talks ELM327 over Bluetooth LE. That means:

| Works | Does not work (needs the ThinkDiag app or a brand tool) |
|---|---|
| Generic OBD-II on every petrol car from 2001 and diesel from 2004 (EU) | VW TP2.0 modules (most VWs before about 2012, except engine/DSG on later PQ35) |
| UDS/KWP2000 over 11-bit CAN on OBD pins 6/14: engine and most modules on 2010+ cars | Ford MS-CAN body modules on pins 3/11 (most Fords before 2017) |
| BMW/MINI D-CAN with extended addressing (if the adapter accepts `ATCEA`) | K-line modules on older cars (BMW before about 2007, early Renault/Kia) |
| Reading and clearing codes, identification, live data | Coding, security access, routines (EPB, injector coding, battery registration…) |

Each model in the catalogue is tagged **Full**, **Partial** or **Engine only** so the app can tell you up front.

## Phase 1: done (this release)

- **Six brand groups** with their module address tables (`docs/catalog.js`):
  - PSA and VW: existing tables, plus EPS, cluster, EPB (PSA) and EPB and infotainment (VW).
  - Renault/Dacia: request/response pairs from the open-source pyren tables. "Find all modules" uses all of them.
  - Ford: HS-CAN module list, with responses at request + 8.
  - Kia/Hyundai: module list, with responses at request + 8, including EV modules (BMS, VCU, MCU, OBC).
  - BMW/MINI: extended addressing (tester 6F1, module address, reply 6xx), with its own frame parser.
- **Model catalogue**: 181 model generations with years, platform, engine families and reach.
  The Service tab shows, for the chosen model and engine, which modules to try and which service functions apply.
- **Service functions** for each brand (oil reset, steering angle, throttle/pedal adaptation, battery
  registration, EPB, DPF, injector coding, TPMS, gearbox adaptation, ABS bleeding, AdBlue, headlight
  levelling, windows, engine adaptation reset, keys). Each is marked by who can do it: this app,
  no tool needed (with the manual procedure), or needs a brand tool.
- **Live data graph**: choose any supported sensors (52 standard PIDs now). Each sensor gets its own lane on a shared
  time axis (30 s / 1 min / 5 min), with tap or hover crosshair values, pause, and min/max. Only the chosen
  sensors are polled, so fewer sensors update faster.
- **Tests tab**: readiness monitors, freeze frame, ECU/vehicle info (mode 09), fuel-trim test (air leak vs fuel
  delivery), cranking and charging test, acceleration timer (0–60, 0–100, 80–120 km/h), engine adaptation reset.
- **Demo cars** for every brand, so everything can be tried without a car.

## Phase 2: needs logs from real cars

Each brand needs a session in **Adapter log**, copied and sent over:

1. Confirm the addresses marked "?" (Modules tab) on a real car of each brand. Use "Find all modules" and save
   the result into `catalog.js`.
2. BMW: check whether the ThinkDiag accepts `ATCEA`. If not, try `ATCP`/29-bit or the adapter's native mode.
3. Ford pre-2017: check whether the ThinkDiag can switch to MS-CAN (some adapters support `STP`/`ATPB` user CAN on pins 3/11).
4. Brand live data (beyond OBD-II): UDS `22xxxx` identifiers per module, e.g. PSA DPF soot load, VW DPF
   ash/soot mass, BMW battery state, Hyundai/Kia EV state of charge, cell voltages and tyre pressures (7A0 `22C00B`).
   These are documented by the open-source projects (pyren/ddt4all for Renault, the HKMC EV PID sheets) and
   can be added as extra lanes in the graph.

## Phase 3: service functions this app could run itself

Only once a function's exact request sequence is confirmed on a real car and can be undone:

- VW: oil service reset over UDS (cluster 17), throttle body adaptation (engine 01, basic settings).
- PSA: oil service reset (cluster), additive (Eolys) reset, DPF forced regeneration (engine running, stationary).
- BMW/MINI: CBS reset (KOMBI), battery registration (DME/BDC).
- Renault: oil service reset (cluster), DPF regeneration, injector code display.
- Ford: BMS reset, DPF regeneration.
- Kia/Hyundai: TPMS sensor ID read-out, EV battery health (SOH, cell voltages).

Every one gets a confirmation dialog, precondition checks (engine off/on, voltage above 12.2 V, speed 0) and a
log entry in the report.

## Phase 4: more of what good scanners do

- Mode 06 on-board test results (misfire counters per cylinder, catalyst and O2 sensor tests).
- Trip computer: instant and average fuel consumption from MAF or fuel rate, cost per trip.
- Saved sessions on the phone: compare a car's report today against last month.
- PDF report export with the analysis, codes and a graph snapshot.
- Custom PIDs: let the user add a module/identifier/formula and graph it.
- Python CLI (`thinkdiag_obd/`): bring over the brand catalogue and the new tests.
- Offline use: a web app manifest and service worker so it opens without internet in the garage.

## Safety rules the app follows

- Nothing that writes to a module (coding, adaptations, routines) runs without a confirmed request sequence and a dialog.
- Clearing codes always asks first and re-reads straight after, to show what is real.
- Driving tests (acceleration timer) tell the user to have a passenger handle the phone, on a closed or empty road.
