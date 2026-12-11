"""Standard OBD-II services: live PIDs (01), DTCs (03/07/0A), clear (04), vehicle info (09)."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Callable

from .elm import Elm327


@dataclass(frozen=True)
class Pid:
    pid: int
    name: str
    unit: str
    nbytes: int
    decode: Callable[[bytes], float]


def _ab(d: bytes) -> int:
    return d[0] * 256 + d[1]


PIDS: dict[int, Pid] = {p.pid: p for p in [
    Pid(0x04, "Engine load", "%", 1, lambda d: d[0] * 100 / 255),
    Pid(0x05, "Coolant temp", "°C", 1, lambda d: d[0] - 40),
    Pid(0x06, "Short fuel trim B1", "%", 1, lambda d: (d[0] - 128) * 100 / 128),
    Pid(0x07, "Long fuel trim B1", "%", 1, lambda d: (d[0] - 128) * 100 / 128),
    Pid(0x0A, "Fuel pressure", "kPa", 1, lambda d: d[0] * 3),
    Pid(0x0B, "Intake manifold pressure", "kPa", 1, lambda d: d[0]),
    Pid(0x0C, "Engine RPM", "rpm", 2, lambda d: _ab(d) / 4),
    Pid(0x0D, "Vehicle speed", "km/h", 1, lambda d: d[0]),
    Pid(0x0E, "Timing advance", "°", 1, lambda d: d[0] / 2 - 64),
    Pid(0x0F, "Intake air temp", "°C", 1, lambda d: d[0] - 40),
    Pid(0x10, "MAF air flow", "g/s", 2, lambda d: _ab(d) / 100),
    Pid(0x11, "Throttle position", "%", 1, lambda d: d[0] * 100 / 255),
    Pid(0x1F, "Run time since start", "s", 2, _ab),
    Pid(0x21, "Distance with MIL on", "km", 2, _ab),
    Pid(0x23, "Fuel rail pressure (diesel)", "kPa", 2, lambda d: _ab(d) * 10),
    Pid(0x2C, "Commanded EGR", "%", 1, lambda d: d[0] * 100 / 255),
    Pid(0x2F, "Fuel level", "%", 1, lambda d: d[0] * 100 / 255),
    Pid(0x31, "Distance since DTC clear", "km", 2, _ab),
    Pid(0x33, "Barometric pressure", "kPa", 1, lambda d: d[0]),
    Pid(0x42, "Control module voltage", "V", 2, lambda d: _ab(d) / 1000),
    Pid(0x46, "Ambient air temp", "°C", 1, lambda d: d[0] - 40),
    Pid(0x49, "Accelerator pedal D", "%", 1, lambda d: d[0] * 100 / 255),
    Pid(0x5C, "Engine oil temp", "°C", 1, lambda d: d[0] - 40),
    Pid(0x5E, "Engine fuel rate", "L/h", 2, lambda d: _ab(d) / 20),
]}

DEFAULT_LIVE = [0x0C, 0x0D, 0x05, 0x04, 0x0B, 0x10, 0x11, 0x0F, 0x23, 0x42, 0x2F, 0x5C]

# Common generic codes; P1xxx/P3xxx and non-P codes are manufacturer specific (PSA).
DTC_TEXT = {
    "P0100": "MAF circuit", "P0101": "MAF range/performance", "P0105": "MAP circuit",
    "P0110": "Intake air temp circuit", "P0115": "Coolant temp circuit", "P0117": "Coolant temp low input",
    "P0118": "Coolant temp high input", "P0120": "Throttle/pedal position sensor A circuit",
    "P0171": "System too lean (bank 1)", "P0172": "System too rich (bank 1)",
    "P0190": "Fuel rail pressure sensor circuit", "P0201": "Injector circuit cylinder 1",
    "P0202": "Injector circuit cylinder 2", "P0203": "Injector circuit cylinder 3",
    "P0204": "Injector circuit cylinder 4", "P0234": "Turbo overboost", "P0299": "Turbo underboost",
    "P0300": "Random/multiple misfire", "P0301": "Misfire cylinder 1", "P0302": "Misfire cylinder 2",
    "P0303": "Misfire cylinder 3", "P0304": "Misfire cylinder 4", "P0325": "Knock sensor 1 circuit",
    "P0335": "Crankshaft position sensor A", "P0340": "Camshaft position sensor A",
    "P0380": "Glow plug/heater circuit A", "P0400": "EGR flow", "P0401": "EGR flow insufficient",
    "P0403": "EGR control circuit", "P0420": "Catalyst efficiency below threshold (bank 1)",
    "P0440": "EVAP system", "P0480": "Cooling fan 1 control circuit", "P0500": "Vehicle speed sensor",
    "P0505": "Idle air control system", "P0562": "System voltage low", "P0563": "System voltage high",
    "P0600": "Serial communication link", "P0605": "Internal control module ROM error",
    "P0700": "Transmission control system (MIL request)",
    "P2002": "DPF efficiency below threshold (bank 1)", "P2463": "DPF soot accumulation",
    "P242F": "DPF restriction - ash accumulation", "P2452": "DPF pressure sensor A circuit",
    "P2453": "DPF pressure sensor A range/performance", "P20E8": "Reductant (AdBlue) pressure too low",
    "P20EE": "SCR NOx catalyst efficiency below threshold",
}


def decode_dtc(b1: int, b2: int) -> str:
    return f"{'PCBU'[b1 >> 6]}{(b1 >> 4) & 3}{b1 & 0xF:X}{b2:02X}"


def describe_dtc(code: str) -> str:
    if code in DTC_TEXT:
        return DTC_TEXT[code]
    if code[1] in "13" or code[0] in "BCU" and code[1] == "1":
        return "manufacturer specific (PSA) - see Peugeot code list"
    return {"P": "powertrain", "C": "chassis", "B": "body", "U": "network"}[code[0]] + " (generic)"


def _find(msgs: list[bytes], prefix: bytes) -> bytes | None:
    for m in msgs:
        if m.startswith(prefix):
            return m[len(prefix):]
    return None


async def read_pid(elm: Elm327, pid: int) -> float | None:
    msgs = await elm.request(f"01{pid:02X}")
    data = _find(msgs, bytes([0x41, pid]))
    p = PIDS.get(pid)
    if data is None or p is None or len(data) < p.nbytes:
        return None
    return p.decode(data[:p.nbytes])


async def supported_pids(elm: Elm327) -> set[int]:
    supported: set[int] = set()
    base = 0x00
    while base <= 0xC0:
        msgs = await elm.request(f"01{base:02X}")
        data = _find(msgs, bytes([0x41, base]))
        if not data or len(data) < 4:
            break
        bits = int.from_bytes(data[:4], "big")
        for i in range(32):
            if bits & (1 << (31 - i)):
                supported.add(base + i + 1)
        if base + 0x20 not in supported:
            break
        base += 0x20
    return supported


async def monitor_status(elm: Elm327) -> tuple[bool, int] | None:
    data = _find(await elm.request("0101"), b"\x41\x01")
    if not data:
        return None
    return bool(data[0] & 0x80), data[0] & 0x7F


async def read_dtcs(elm: Elm327, mode: str = "03") -> list[str]:
    """mode 03 = stored, 07 = pending, 0A = permanent."""
    resp_sid = int(mode, 16) + 0x40
    codes: list[str] = []
    for m in await elm.request(mode, timeout=10):
        if not m or m[0] != resp_sid:
            continue
        payload = m[2:] if elm.is_can else m[1:]
        if elm.is_can and len(m) > 1:
            payload = payload[:m[1] * 2]
        for i in range(0, len(payload) - 1, 2):
            if payload[i] == 0 and payload[i + 1] == 0:
                continue
            code = decode_dtc(payload[i], payload[i + 1])
            if code not in codes:
                codes.append(code)
    return codes


async def clear_dtcs(elm: Elm327) -> bool:
    msgs = await elm.request("04", timeout=10)
    return any(m[:1] == b"\x44" for m in msgs)


async def read_vin(elm: Elm327) -> str | None:
    msgs = [m for m in await elm.request("0902", timeout=10) if m[:2] == b"\x49\x02"]
    if not msgs:
        return None
    if elm.is_can:
        raw = msgs[0][3:]
    else:  # one line per 4-byte chunk: 49 02 <seq> d d d d
        raw = b"".join(m[3:] for m in sorted(msgs, key=lambda m: m[2]))
    vin = bytes(b for b in raw if 0x20 < b < 0x7F).decode("ascii", "replace")
    return vin[-17:] if len(vin) >= 17 else vin or None


WMI = {
    "VF3": "Peugeot (France)", "VR3": "Peugeot (2010s+, Stellantis)", "VF7": "Citroën",
    "VR7": "Citroën / DS", "VF1": "Renault", "VXK": "Opel (PSA platform)", "8AD": "Peugeot (Argentina)",
    "9V8": "Peugeot (Brazil)", "LDC": "Dongfeng Peugeot-Citroën",
}

MODEL_YEAR = dict(zip("ABCDEFGHJKLMNPRSTVWXY123456789",
                      list(range(2010, 2031)) + list(range(2001, 2010))))


def describe_vin(vin: str) -> str:
    make = WMI.get(vin[:3], "unknown manufacturer")
    year = MODEL_YEAR.get(vin[9]) if len(vin) >= 10 else None
    return f"{make}" + (f", model year ~{year}" if year else "")
