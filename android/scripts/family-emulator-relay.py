"""Expose an emulator's family invitation listener on a temporary test LAN address."""

import argparse
import ipaddress
import os
import re
import socketserver
import subprocess
import threading
import time


PORT = 39742
SETTING = "gwy_family_emulator_relay"


class Relay(socketserver.BaseRequestHandler):
    def handle(self):
        if ipaddress.ip_address(self.client_address[0]) not in self.server.network:
            return

        self.request.settimeout(30)
        with subprocess.Popen(
            [*self.server.adb, "shell", "-T", "toybox", "nc", self.server.guest_ip, str(PORT)],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
        ) as guest:
            def upload():
                try:
                    while chunk := self.request.recv(16_384):
                        guest.stdin.write(chunk)
                        guest.stdin.flush()
                except OSError:
                    pass
                finally:
                    try:
                        guest.stdin.close()
                    except OSError:
                        pass

            sender = threading.Thread(target=upload, daemon=True)
            sender.start()
            try:
                while chunk := os.read(guest.stdout.fileno(), 16_384):
                    self.request.sendall(chunk)
            except OSError:
                pass
            finally:
                if guest.poll() is None:
                    guest.terminate()
                sender.join(1)


class RelayServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("address", type=ipaddress.IPv4Address, help="Mac Wi-Fi address")
    parser.add_argument("network", type=ipaddress.IPv4Network, help="Allowed Wi-Fi subnet")
    parser.add_argument("--serial", default="emulator-5554")
    parser.add_argument("--minutes", type=int, default=10)
    options = parser.parse_args()
    if not re.fullmatch(r"emulator-\d+", options.serial):
        parser.error("Choose an Android Emulator device.")
    if not options.network.is_private or options.address not in options.network:
        parser.error("Choose an address on the private test subnet.")
    if not 1 <= options.minutes <= 60:
        parser.error("Choose a duration from 1 to 60 minutes.")

    adb = ["adb", "-s", options.serial]

    def shell(*args):
        return subprocess.check_output([*adb, "shell", *args], text=True, timeout=5).strip()

    guest = re.search(r"\binet (\d+\.\d+\.\d+\.\d+)/", shell("ip", "-o", "-4", "addr", "show", "wlan0"))
    if not guest:
        parser.error("Connect the emulator to virtual Wi-Fi first.")

    address = str(options.address)
    with RelayServer((address, PORT), Relay) as server:
        server.adb = adb
        server.network = options.network
        server.guest_ip = guest[1]
        server.timeout = 1
        previous = shell("settings", "get", "global", SETTING)
        shell("settings", "put", "global", SETTING, address)
        print(f"Family invitation relay: {address}:{PORT} for {options.minutes} minutes.", flush=True)
        deadline = time.monotonic() + options.minutes * 60
        try:
            while time.monotonic() < deadline:
                server.handle_request()
        except KeyboardInterrupt:
            pass
        finally:
            if shell("settings", "get", "global", SETTING) == address:
                if previous == "null":
                    shell("settings", "delete", "global", SETTING)
                else:
                    shell("settings", "put", "global", SETTING, previous)


if __name__ == "__main__":
    main()
