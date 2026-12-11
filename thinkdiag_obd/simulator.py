"""A fake ELM327 on a Peugeot 308 1.6 BlueHDi, for trying the tool without a car."""
from __future__ import annotations

import asyncio
import math
import time

from .transport import Transport

VIN = b"VF3LBBHZHFS012345"


def _frames(payload: bytes) -> list[str]:
    """Format a payload the way an ELM327 prints it on CAN with headers off."""
    if len(payload) <= 7:
        return [payload.hex(" ").upper()]
    out = [f"{len(payload):03X}", "0:" + payload[:6].hex(" ").upper()]
    rest, n = payload[6:], 1
    while rest:
        out.append(f"{n % 16:X}:" + rest[:7].ljust(7, b"\x00").hex(" ").upper())
        rest, n = rest[7:], n + 1
    return out


class SimTransport(Transport):
    def __init__(self) -> None:
        super().__init__()
        self.t0 = time.monotonic()
        self.header = 0x7DF
        self.dtcs_cleared = False

    def _pid(self, pid: int) -> bytes | None:
        t = time.monotonic() - self.t0
        rpm = 850 + 1400 * (0.5 + 0.5 * math.sin(t / 3))
        speed = max(0, 55 + 45 * math.sin(t / 7))
        coolant = min(90, 20 + t * 2)
        vals = {
            0x04: [int(25 + 30 * (rpm - 850) / 1400)],
            0x05: [int(coolant + 40)],
            0x0B: [int(100 + 80 * (rpm - 850) / 1400)],
            0x0C: list(int(rpm * 4).to_bytes(2, "big")),
            0x0D: [int(speed)],
            0x0F: [int(28 + 40)],
            0x10: list(int((5 + rpm / 60) * 100).to_bytes(2, "big")),
            0x11: [int(15 + 60 * (rpm - 850) / 1400)],
            0x1F: list(int(t).to_bytes(2, "big")),
            0x21: [0, 42],
            0x23: list(int((30000 + 60000 * (rpm - 850) / 1400) / 10).to_bytes(2, "big")),
            0x2F: [int(0.62 * 255)],
            0x31: [0x01, 0x2C],
            0x33: [101],
            0x42: list(int(14150 + 50 * math.sin(t)).to_bytes(2, "big")),
            0x46: [12 + 40],
            0x5C: [int(min(95, 15 + t * 1.5) + 40)],
        }
        if pid in vals:
            return bytes(vals[pid])
        if pid % 0x20 == 0:
            mask = 0
            for p in [*vals, 0x01, 0x20, 0x40]:
                if pid < p <= pid + 0x20:
                    mask |= 1 << (32 - (p - pid))
            return mask.to_bytes(4, "big") if mask else None
        if pid == 0x01:
            return bytes([0x00, 0x07, 0xE5, 0x00]) if self.dtcs_cleared else bytes([0x82, 0x07, 0xE5, 0x00])
        return None

    def _answer(self, cmd: str) -> list[str]:
        c = cmd.upper().replace(" ", "")
        if c == "ATZ":
            return ["", "ELM327 v1.5"]
        if c == "ATI":
            return ["ELM327 v1.5 (simulated)"]
        if c == "ATRV":
            return ["14.2V"]
        if c == "ATDPN":
            return ["A6"]
        if c.startswith("ATSH"):
            self.header = int(c[4:], 16)
            return ["OK"]
        if c.startswith("AT"):
            return ["OK"]
        if self.header == 0x6A8:          # PSA engine ECU (UDS)
            return self._psa_engine(c)
        if self.header not in (0x7DF, 0x7E0):
            return ["NO DATA"]
        if c.startswith("01") and len(c) == 4:
            d = self._pid(int(c[2:], 16))
            return _frames(bytes([0x41, int(c[2:], 16)]) + d) if d is not None else ["NO DATA"]
        if c == "03":
            return ["43 00"] if self.dtcs_cleared else _frames(bytes.fromhex("43 02 03 80 20 02"))
        if c == "07":
            return ["47 00"] if self.dtcs_cleared else _frames(bytes.fromhex("47 01 04 01"))
        if c == "0A":
            return _frames(bytes.fromhex("4A 00"))
        if c == "04":
            self.dtcs_cleared = True
            return ["44"]
        if c == "0902":
            return _frames(b"\x49\x02\x01" + VIN)
        return ["NO DATA"]

    def _psa_engine(self, c: str) -> list[str]:
        if c == "1003":
            return _frames(bytes.fromhex("50 03 00 32 01 F4"))
        if c == "22F190":
            return _frames(b"\x62\xF1\x90" + VIN)
        if c == "22F187":
            return _frames(b"\x62\xF1\x87" + b"9810234580")
        if c == "22F195":
            return _frames(b"\x62\xF1\x95" + b"SW 1037541234")
        if c == "1902FF":
            return _frames(bytes.fromhex("59 02 FF 03 80 00 2F 20 02 00 08 24 63 00 08"))
        if c.startswith("22"):
            return _frames(bytes.fromhex(f"7F 22 31"))
        return _frames(bytes.fromhex(f"7F {c[:2]} 11"))

    async def write(self, data: bytes) -> None:
        for cmd in data.decode("ascii").split("\r"):
            if not cmd:
                continue
            await asyncio.sleep(0.01)
            reply = "\r".join(self._answer(cmd)) + "\r\r>"
            self._feed(reply.encode("ascii"))
