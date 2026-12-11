"""Byte transports to the adapter: Bluetooth LE (ThinkDiag), serial/COM port, and a simulator."""
from __future__ import annotations

import asyncio
import logging
import threading

log = logging.getLogger(__name__)

# (service, write characteristic, notify characteristic) pairs used by common BLE OBD dongles.
KNOWN_UART_PROFILES = [
    ("0000fff0-0000-1000-8000-00805f9b34fb", "0000fff2-0000-1000-8000-00805f9b34fb", "0000fff1-0000-1000-8000-00805f9b34fb"),
    ("0000ffe0-0000-1000-8000-00805f9b34fb", "0000ffe1-0000-1000-8000-00805f9b34fb", "0000ffe1-0000-1000-8000-00805f9b34fb"),
    ("6e400001-b5a3-f393-e0a9-e50e24dcca9e", "6e400002-b5a3-f393-e0a9-e50e24dcca9e", "6e400003-b5a3-f393-e0a9-e50e24dcca9e"),
    ("000018f0-0000-1000-8000-00805f9b34fb", "00002af1-0000-1000-8000-00805f9b34fb", "00002af0-0000-1000-8000-00805f9b34fb"),
]

THINKDIAG_NAME_HINTS = ("thinkdiag", "tkd", "dbscar", "thinkcar", "launch")


class Transport:
    """Buffered byte stream. Subclasses call _feed() with received bytes."""

    def __init__(self) -> None:
        self._buf = bytearray()
        self._event = asyncio.Event()
        self._loop: asyncio.AbstractEventLoop | None = None

    async def open(self) -> None:
        self._loop = asyncio.get_running_loop()

    async def close(self) -> None:
        pass

    async def write(self, data: bytes) -> None:
        raise NotImplementedError

    def _feed(self, data: bytes) -> None:
        log.debug("RX raw %r", bytes(data))
        self._buf += data
        self._event.set()

    def _feed_threadsafe(self, data: bytes) -> None:
        assert self._loop is not None
        self._loop.call_soon_threadsafe(self._feed, bytes(data))

    def clear(self) -> None:
        self._buf.clear()

    async def read_until(self, terminator: bytes, timeout: float) -> bytes:
        loop = asyncio.get_running_loop()
        deadline = loop.time() + timeout
        while terminator not in self._buf:
            remaining = deadline - loop.time()
            if remaining <= 0:
                got = bytes(self._buf)
                self._buf.clear()
                raise TimeoutError(f"no {terminator!r} within {timeout}s (got {got!r})")
            self._event.clear()
            try:
                await asyncio.wait_for(self._event.wait(), remaining)
            except asyncio.TimeoutError:
                pass
        idx = self._buf.index(terminator) + len(terminator)
        out = bytes(self._buf[:idx])
        del self._buf[:idx]
        return out

    async def read_for(self, seconds: float) -> bytes:
        """Collect whatever arrives within `seconds` (used by probe)."""
        await asyncio.sleep(seconds)
        out = bytes(self._buf)
        self._buf.clear()
        return out


# --------------------------------------------------------------------------- BLE

async def scan_ble(timeout: float = 8.0, show_all: bool = False):
    from bleak import BleakScanner

    found = await BleakScanner.discover(timeout=timeout, return_adv=True)
    result = []
    for dev, adv in found.values():
        name = dev.name or adv.local_name or ""
        likely = any(h in name.lower() for h in THINKDIAG_NAME_HINTS)
        if show_all or likely:
            result.append((dev.address, name, adv.rssi, likely, list(adv.service_uuids)))
    result.sort(key=lambda r: (not r[3], -(r[2] or -999)))
    return result


class BleTransport(Transport):
    def __init__(self, address: str, write_char: str | None = None, notify_char: str | None = None) -> None:
        super().__init__()
        self.address = address
        self.write_char = write_char
        self.notify_char = notify_char
        self._client = None
        self._write_response = False

    async def open(self) -> None:
        await super().open()
        from bleak import BleakClient

        self._client = BleakClient(self.address, timeout=20.0)
        await self._client.connect()
        if not (self.write_char and self.notify_char):
            self.write_char, self.notify_char = self._pick_chars()
        wchar = self._client.services.get_characteristic(self.write_char)
        if wchar is None:
            raise RuntimeError(f"write characteristic {self.write_char} not found")
        self._write_response = "write-without-response" not in wchar.properties
        log.info("BLE write=%s notify=%s", self.write_char, self.notify_char)
        await self._client.start_notify(self.notify_char, lambda _c, data: self._feed(bytes(data)))

    def _pick_chars(self) -> tuple[str, str]:
        services = self._client.services
        for svc, w, n in KNOWN_UART_PROFILES:
            s = services.get_service(svc)
            if s and s.get_characteristic(w) and s.get_characteristic(n):
                return w, n
        # Fallback: first service that has both a writable and a notifying characteristic.
        for s in services:
            writes = [c for c in s.characteristics if {"write", "write-without-response"} & set(c.properties)]
            notes = [c for c in s.characteristics if {"notify", "indicate"} & set(c.properties)]
            if writes and notes and not s.uuid.startswith("00001800") and not s.uuid.startswith("00001801"):
                return writes[0].uuid, notes[0].uuid
        raise RuntimeError("no UART-like BLE service found; run `probe` and pass --write-char/--notify-char")

    def describe_gatt(self) -> list[str]:
        lines = []
        for s in self._client.services:
            lines.append(f"service {s.uuid}  {s.description}")
            for c in s.characteristics:
                lines.append(f"   char {c.uuid}  [{', '.join(c.properties)}]  {c.description}")
        return lines

    async def write(self, data: bytes) -> None:
        log.debug("TX raw %r", data)
        for i in range(0, len(data), 20):
            await self._client.write_gatt_char(self.write_char, data[i:i + 20], response=self._write_response)

    async def close(self) -> None:
        if self._client and self._client.is_connected:
            try:
                await self._client.stop_notify(self.notify_char)
            except Exception:
                pass
            await self._client.disconnect()


# --------------------------------------------------------------------------- Serial

class SerialTransport(Transport):
    """Classic Bluetooth SPP (shows up as a COM port on Windows) or USB ELM327."""

    def __init__(self, port: str, baudrate: int = 38400) -> None:
        super().__init__()
        self.port = port
        self.baudrate = baudrate
        self._ser = None
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    async def open(self) -> None:
        await super().open()
        import serial

        self._ser = serial.Serial(self.port, self.baudrate, timeout=0.1)
        self._thread = threading.Thread(target=self._reader, daemon=True)
        self._thread.start()

    def _reader(self) -> None:
        while not self._stop.is_set():
            data = self._ser.read(256)
            if data:
                self._feed_threadsafe(data)

    async def write(self, data: bytes) -> None:
        log.debug("TX raw %r", data)
        await asyncio.to_thread(self._ser.write, data)

    async def close(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=1)
        if self._ser:
            self._ser.close()
