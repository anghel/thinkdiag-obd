"""ELM327 command layer: AT setup, request/response parsing, ISO-TP frame reassembly."""
from __future__ import annotations

import asyncio
import logging
import re

from .transport import Transport

log = logging.getLogger(__name__)

ERRORS = ("NO DATA", "UNABLE TO CONNECT", "CAN ERROR", "BUS ERROR", "BUS INIT: ERROR", "STOPPED",
          "BUFFER FULL", "FB ERROR", "DATA ERROR", "ERROR", "?", "ACT ALERT", "LV RESET")

PROTOCOLS = {
    "0": "Automatic", "1": "SAE J1850 PWM", "2": "SAE J1850 VPW", "3": "ISO 9141-2",
    "4": "ISO 14230-4 KWP (5 baud init)", "5": "ISO 14230-4 KWP (fast init)",
    "6": "ISO 15765-4 CAN 11bit 500k", "7": "ISO 15765-4 CAN 29bit 500k",
    "8": "ISO 15765-4 CAN 11bit 250k", "9": "ISO 15765-4 CAN 29bit 250k",
    "A": "SAE J1939 CAN",
}


class ElmError(RuntimeError):
    pass


class Elm327:
    def __init__(self, transport: Transport, timeout: float = 5.0) -> None:
        self.t = transport
        self.timeout = timeout
        self.protocol = "0"
        self.adapter_id = ""
        self._lock = asyncio.Lock()

    @property
    def is_can(self) -> bool:
        return self.protocol in ("6", "7", "8", "9", "B", "C")

    async def cmd(self, command: str, timeout: float | None = None) -> list[str]:
        async with self._lock:
            self.t.clear()
            log.debug("TX %s", command)
            await self.t.write((command + "\r").encode("ascii"))
            raw = await self.t.read_until(b">", timeout or self.timeout)
        text = raw.decode("ascii", "replace").replace("\x00", "").replace(">", "")
        lines = [ln.strip() for ln in re.split(r"[\r\n]+", text)]
        lines = [ln for ln in lines
                 if ln and ln.upper().replace(" ", "") != command.upper().replace(" ", "")
                 and not ln.upper().startswith("SEARCHING") and ln.upper() != "BUS INIT: ...OK"]
        log.debug("RX %s", lines)
        return lines

    async def at(self, command: str, timeout: float | None = None) -> str:
        return " ".join(await self.cmd(command, timeout))

    async def initialize(self, protocol: str = "0") -> None:
        try:
            await self.cmd("ATZ", timeout=4)
        except TimeoutError:
            # Some clones never print a prompt after reset; give it a moment and resync.
            await asyncio.sleep(1)
        for c in ("ATE0", "ATL0", "ATS0", "ATH0", "ATAT1"):
            await self.at(c)
        self.adapter_id = await self.at("ATI")
        await self.at(f"ATSP{protocol}")
        # Trigger protocol detection with a harmless request, then read back what was chosen.
        lines = await self.cmd("0100", timeout=15)
        if any(ln.upper().startswith("UNABLE TO CONNECT") for ln in lines):
            raise ElmError("adapter could not talk to the car (ignition on? correct protocol?)")
        dpn = (await self.at("ATDPN")).upper().lstrip("A")
        self.protocol = dpn[:1] if dpn else protocol

    async def voltage(self) -> str:
        return await self.at("ATRV")

    async def request(self, hexcmd: str, timeout: float | None = None) -> list[bytes]:
        """Send an OBD/UDS request, return one bytes object per responding message."""
        lines = await self.cmd(hexcmd, timeout)
        upper = [ln.upper() for ln in lines]
        if any(u.startswith("UNABLE TO CONNECT") for u in upper):
            raise ElmError("UNABLE TO CONNECT")
        return parse_messages(lines)


def parse_messages(lines: list[str]) -> list[bytes]:
    msgs: list[bytes] = []
    multi: bytearray | None = None
    multi_len = 0
    for ln in lines:
        u = ln.replace(" ", "").upper()
        if any(u.startswith(e.replace(" ", "")) for e in ERRORS):
            continue
        if re.fullmatch(r"[0-9A-F]{3}", u):          # ISO-TP total length header
            if multi:
                msgs.append(bytes(multi[:multi_len] if multi_len else multi))
            multi, multi_len = bytearray(), int(u, 16)
            continue
        m = re.fullmatch(r"([0-9A-F]):([0-9A-F]*)", u)  # ISO-TP consecutive frame "N:data"
        if m:
            if multi is None:
                multi = bytearray()
            if re.fullmatch(r"(?:[0-9A-F]{2})*", m.group(2)):
                multi += bytes.fromhex(m.group(2))
            continue
        if re.fullmatch(r"(?:[0-9A-F]{2})+", u):
            if multi:
                msgs.append(bytes(multi[:multi_len] if multi_len else multi))
                multi, multi_len = None, 0
            msgs.append(bytes.fromhex(u))
    if multi:
        msgs.append(bytes(multi[:multi_len] if multi_len else multi))
    return msgs
