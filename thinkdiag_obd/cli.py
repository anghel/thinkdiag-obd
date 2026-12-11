"""Command line: scan, probe, info, live, dtc, clear, psa."""
from __future__ import annotations

import argparse
import asyncio
import contextlib
import csv
import logging
import sys
import time
from datetime import datetime

from . import obd, psa
from .elm import PROTOCOLS, Elm327, ElmError
from .transport import BleTransport, SerialTransport, Transport, scan_ble


# --------------------------------------------------------------------------- connection

async def pick_transport(args) -> Transport:
    if args.sim:
        from .simulator import SimTransport
        return SimTransport()
    if args.port:
        return SerialTransport(args.port, args.baud)
    address = args.ble
    if not address:
        print("Scanning for ThinkDiag over Bluetooth LE...")
        devices = await scan_ble(timeout=8)
        likely = [d for d in devices if d[3]]
        if not likely:
            sys.exit("No ThinkDiag found. Plug it into the OBD port, switch ignition on, "
                     "close the ThinkDiag phone app, then run `scan --all`.")
        address = likely[0][0]
        print(f"Using {likely[0][1]} [{address}]")
    return BleTransport(address, args.write_char, args.notify_char)


@contextlib.asynccontextmanager
async def connected(args, init: bool = True):
    t = await pick_transport(args)
    await t.open()
    elm = Elm327(t)
    try:
        if init:
            try:
                await elm.initialize(args.protocol)
            except TimeoutError as e:
                sys.exit(f"Adapter did not answer ELM327 commands ({e}).\n"
                         "The ThinkDiag may only speak Launch's own protocol - run `probe` and see README.")
            except ElmError as e:
                sys.exit(f"Adapter error: {e}")
        yield elm
    finally:
        await t.close()


def fmt(v: float | None, unit: str) -> str:
    if v is None:
        return "-"
    return f"{v:.0f} {unit}" if abs(v) >= 100 or float(v).is_integer() else f"{v:.1f} {unit}"


# --------------------------------------------------------------------------- commands

async def cmd_scan(args) -> None:
    devices = await scan_ble(args.timeout, args.all)
    if not devices:
        print("Nothing found." + ("" if args.all else " Try --all."))
    for addr, name, rssi, likely, uuids in devices:
        print(f"{'*' if likely else ' '} {addr}  {rssi:>4} dBm  {name or '(no name)'}")
        if args.all and uuids:
            print(f"      {', '.join(uuids)}")


async def cmd_probe(args) -> None:
    """Dump GATT layout and the raw replies to a few ELM327 commands - for unknown adapters."""
    t = await pick_transport(args)
    await t.open()
    try:
        if isinstance(t, BleTransport):
            print("\n".join(t.describe_gatt()))
            print(f"\nusing write={t.write_char} notify={t.notify_char}\n")
        for c in ("ATZ", "ATI", "AT@1", "ATRV", "0100"):
            t.clear()
            await t.write((c + "\r").encode())
            raw = await t.read_for(2.5)
            print(f"{c:<5} -> {raw.hex(' ') or '(nothing)'}")
            if raw:
                print(f"         {raw!r}")
    finally:
        await t.close()


async def cmd_info(args) -> None:
    async with connected(args) as elm:
        print(f"Adapter     : {elm.adapter_id}")
        print(f"Battery     : {await elm.voltage()}")
        print(f"Protocol    : {elm.protocol} - {PROTOCOLS.get(elm.protocol, '?')}")
        vin = await obd.read_vin(elm)
        print(f"VIN         : {vin or 'not reported'}" + (f"  ({obd.describe_vin(vin)})" if vin else ""))
        st = await obd.monitor_status(elm)
        if st:
            print(f"Check engine: {'ON' if st[0] else 'off'}, {st[1]} stored code(s)")
        sup = await obd.supported_pids(elm)
        known = sorted(p for p in sup if p in obd.PIDS)
        print(f"Live PIDs   : {len(sup)} supported, {len(known)} decoded here:")
        for p in known:
            print(f"   {p:02X}  {obd.PIDS[p].name}")


async def cmd_live(args) -> None:
    async with connected(args) as elm:
        sup = await obd.supported_pids(elm)
        wanted = [int(x, 16) for x in args.pids.split(",")] if args.pids else obd.DEFAULT_LIVE
        pids = [p for p in wanted if p in obd.PIDS and (p in sup or not sup)]
        if not pids:
            sys.exit("None of the requested PIDs are supported by this car.")
        writer = None
        fh = None
        if args.csv:
            fh = open(args.csv, "w", newline="", encoding="utf-8")
            writer = csv.writer(fh)
            writer.writerow(["time"] + [f"{obd.PIDS[p].name} ({obd.PIDS[p].unit})" for p in pids])
        print("\x1b[2J", end="")
        try:
            n = 0
            while args.count == 0 or n < args.count:
                start = time.monotonic()
                values = {p: await obd.read_pid(elm, p) for p in pids}
                lines = [f"ThinkDiag live data  {datetime.now():%H:%M:%S}   (Ctrl+C to stop)", ""]
                lines += [f"  {obd.PIDS[p].name:<30} {fmt(values[p], obd.PIDS[p].unit):>12}" for p in pids]
                lines.append(f"\n  refresh {time.monotonic() - start:.2f}s")
                print("\x1b[H" + "\n".join(ln + "\x1b[K" for ln in lines), flush=True)
                if writer:
                    writer.writerow([datetime.now().isoformat(timespec="milliseconds")] +
                                    ["" if values[p] is None else round(values[p], 3) for p in pids])
                n += 1
                await asyncio.sleep(max(0.0, args.interval - (time.monotonic() - start)))
        except (KeyboardInterrupt, asyncio.CancelledError):
            pass
        finally:
            if fh:
                fh.close()
                print(f"\nSaved {args.csv}")


async def cmd_dtc(args) -> None:
    async with connected(args) as elm:
        st = await obd.monitor_status(elm)
        if st:
            print(f"Check engine light: {'ON' if st[0] else 'off'}\n")
        for mode, label in (("03", "Stored"), ("07", "Pending"), ("0A", "Permanent")):
            codes = await obd.read_dtcs(elm, mode)
            print(f"{label} codes: {len(codes) or 'none'}")
            for c in codes:
                print(f"   {c}  {obd.describe_dtc(c)}")


async def cmd_clear(args) -> None:
    if not args.yes:
        ans = input("Clear all trouble codes and reset readiness monitors? Engine must be OFF, ignition ON. [y/N] ")
        if ans.strip().lower() not in ("y", "yes"):
            print("Cancelled.")
            return
    async with connected(args) as elm:
        print("Codes cleared." if await obd.clear_dtcs(elm) else "The car did not confirm the clear.")


async def cmd_psa(args) -> None:
    tx, rx = (int(args.tx, 16), int(args.rx, 16)) if args.tx and args.rx else psa.MODULES[args.module]
    async with connected(args) as elm:
        s = psa.PsaSession(elm, tx, rx)
        try:
            kind = await s.open()
            print(f"Module {args.module if not args.tx else 'custom'}  tx={tx:03X} rx={rx:03X}  protocol: {kind}\n")
            ident = await s.identification()
            for k, v in ident.items():
                print(f"  {k:<26}: {v}")
            if not ident:
                print("  (no identification returned - module may not exist at these CAN ids)")
            dtcs = await s.read_dtcs()
            print(f"\nManufacturer DTCs: {len(dtcs) or 'none'}")
            for code, flags in dtcs:
                print(f"   {code:<10} {obd.describe_dtc(code[:5]):<45} [{flags}]")
        finally:
            await s.close()


# --------------------------------------------------------------------------- main

def build_parser() -> argparse.ArgumentParser:
    common = argparse.ArgumentParser(add_help=False)
    g = common.add_argument_group("connection")
    g.add_argument("--ble", metavar="ADDR", help="BLE address of the ThinkDiag (default: auto-scan)")
    g.add_argument("--port", metavar="COM", help="serial port instead of BLE, e.g. COM5")
    g.add_argument("--baud", type=int, default=38400)
    g.add_argument("--sim", action="store_true", help="use the built-in Peugeot simulator")
    g.add_argument("--protocol", default="0", help="ELM protocol: 0=auto, 6=CAN 11bit 500k (most Peugeots 2008+)")
    g.add_argument("--write-char", help="override BLE write characteristic UUID")
    g.add_argument("--notify-char", help="override BLE notify characteristic UUID")
    g.add_argument("-v", "--verbose", action="store_true", help="log every byte sent/received")

    p = argparse.ArgumentParser(prog="thinkdiag-obd", description="OBD-II reader for ThinkDiag TKD01 on Peugeot cars")
    sub = p.add_subparsers(dest="command", required=True)

    s = sub.add_parser("scan", parents=[common], help="find the ThinkDiag over Bluetooth LE")
    s.add_argument("--all", action="store_true", help="list every BLE device")
    s.add_argument("--timeout", type=float, default=8)
    s.set_defaults(func=cmd_scan)

    sub.add_parser("probe", parents=[common], help="dump BLE services and raw adapter replies").set_defaults(func=cmd_probe)
    sub.add_parser("info", parents=[common], help="adapter, VIN, protocol, supported PIDs").set_defaults(func=cmd_info)

    s = sub.add_parser("live", parents=[common], help="live dashboard of sensor values")
    s.add_argument("--pids", help="comma separated hex PIDs, e.g. 0C,0D,05")
    s.add_argument("--interval", type=float, default=1.0)
    s.add_argument("--count", type=int, default=0, help="stop after N refreshes (0 = until Ctrl+C)")
    s.add_argument("--csv", help="also log values to this CSV file")
    s.set_defaults(func=cmd_live)

    sub.add_parser("dtc", parents=[common], help="read stored/pending/permanent trouble codes").set_defaults(func=cmd_dtc)

    s = sub.add_parser("clear", parents=[common], help="clear trouble codes (mode 04)")
    s.add_argument("--yes", action="store_true", help="do not ask for confirmation")
    s.set_defaults(func=cmd_clear)

    s = sub.add_parser("psa", parents=[common], help="Peugeot ECU identification and DTCs (experimental)")
    s.add_argument("--module", choices=sorted(psa.MODULES), default="engine")
    s.add_argument("--tx", help="custom request CAN id (hex)")
    s.add_argument("--rx", help="custom response CAN id (hex)")
    s.set_defaults(func=cmd_psa)
    return p


def main(argv: list[str] | None = None) -> None:
    args = build_parser().parse_args(argv)
    logging.basicConfig(level=logging.DEBUG if args.verbose else logging.WARNING,
                        format="%(asctime)s %(name)s %(message)s")
    try:
        asyncio.run(args.func(args))
    except KeyboardInterrupt:
        pass
    except Exception as e:  # turn Bluetooth/serial failures into one readable line
        if args.verbose:
            raise
        name = type(e).__name__
        if "Bluetooth" in name or "Bleak" in name:
            sys.exit(f"Bluetooth error: {e}. Is Bluetooth on and the ThinkDiag powered (in the car's OBD port)?")
        if "Serial" in name:
            sys.exit(f"Serial port error: {e}")
        raise
