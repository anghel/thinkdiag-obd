"""Peugeot / PSA manufacturer diagnostics over CAN (experimental).

PSA cars from ~2008 on expose ECUs on the diagnostic CAN with their own request/response IDs
(not the OBD 7E0/7E8 pair). Older ECUs speak KWP2000-on-CAN, newer ones UDS. We try UDS first and
fall back to KWP2000. Reading is safe; this module never writes or clears anything.
"""
from __future__ import annotations

from .elm import Elm327
from .obd import decode_dtc

# name -> (request CAN id, response CAN id). Engine and BSI are the widely documented pairs;
# pass custom ids with --tx/--rx for other modules.
MODULES = {
    "engine": (0x6A8, 0x688),
    "bsi": (0x752, 0x652),
    "obd-engine": (0x7E0, 0x7E8),
}

UDS_IDS = {
    0xF190: "VIN", 0xF187: "Part number", 0xF18C: "ECU serial",
    0xF191: "Hardware number", 0xF195: "Software version", 0xF18A: "Supplier",
}

UDS_DTC_STATUS = [(0x01, "failed now"), (0x04, "pending"), (0x08, "confirmed"), (0x80, "warning lamp")]


class PsaSession:
    def __init__(self, elm: Elm327, tx: int, rx: int) -> None:
        self.elm, self.tx, self.rx = elm, tx, rx
        self.kind = "?"

    async def open(self) -> str:
        e = self.elm
        if not e.is_can:
            await e.at("ATSP6")
            e.protocol = "6"
        for c in (f"ATSH{self.tx:03X}", f"ATCRA{self.rx:03X}", f"ATFCSH{self.tx:03X}",
                  "ATFCSD300000", "ATFCSM1", "ATSTFF"):
            await e.at(c)
        for req, ok, kind in (("1003", 0x50, "UDS"), ("10C0", 0x50, "KWP2000")):
            msgs = await e.request(req)
            if any(m[:1] == bytes([ok]) for m in msgs):
                self.kind = kind
                return kind
        self.kind = "UDS?"   # no session reply; still try default-session reads
        return self.kind

    async def close(self) -> None:
        for c in ("ATCRA", "ATFCSM0", "ATSH7DF", "ATST32"):
            try:
                await self.elm.at(c)
            except Exception:
                pass

    async def _req(self, hexcmd: str, positive: int) -> bytes | None:
        for m in await self.elm.request(hexcmd, timeout=8):
            if m[:1] == bytes([positive]):
                return m
        return None

    async def identification(self) -> dict[str, str]:
        out: dict[str, str] = {}
        if self.kind.startswith("UDS"):
            for did, name in UDS_IDS.items():
                m = await self._req(f"22{did:04X}", 0x62)
                if m and len(m) > 3:
                    out[name] = _printable(m[3:])
        if not out:
            m = await self._req("2180", 0x61) or await self._req("1A80", 0x5A)
            if m:
                out["ECU identification (raw)"] = m[2:].hex(" ").upper()
                txt = _printable(m[2:])
                if txt:
                    out["ECU identification (text)"] = txt
        return out

    async def read_dtcs(self) -> list[tuple[str, str]]:
        m = await self._req("1902FF", 0x59)
        if m:
            recs = m[3:]
            out = []
            for i in range(0, len(recs) - 3, 4):
                b1, b2, ftb, st = recs[i:i + 4]
                if b1 == b2 == ftb == 0:
                    continue
                flags = ", ".join(n for bit, n in UDS_DTC_STATUS if st & bit) or f"status {st:02X}"
                out.append((f"{decode_dtc(b1, b2)}-{ftb:02X}", flags))
            return out
        m = await self._req("1800FF00", 0x58)   # KWP2000 readDTCByStatus
        if m:
            recs = m[2:]
            out = []
            for i in range(0, len(recs) - 2, 3):
                b1, b2, st = recs[i:i + 3]
                out.append((decode_dtc(b1, b2), f"status {st:02X}"))
            return out
        return []


def _printable(b: bytes) -> str:
    s = bytes(c for c in b if 0x20 <= c < 0x7F).decode("ascii").strip()
    return s if len(s) >= max(2, len(b) // 2) else b.hex(" ").upper()
