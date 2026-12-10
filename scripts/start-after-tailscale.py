#!/usr/bin/env python3
"""Start named Docker apps only after their configured bind address exists."""
import argparse
import ipaddress
import json
import re
import subprocess
import time


def start_when_ready(address, containers, timeout=180, run=subprocess.run,
                     now=time.monotonic, sleep=time.sleep, wait_only=False):
    address = str(ipaddress.ip_address(address))
    if (not containers and not wait_only) or any(not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.-]{0,127}', name) for name in containers):
        raise ValueError('Explicit, valid container names are required.')
    deadline = now() + timeout
    while True:
        result = run(['ip', '-j', 'address', 'show'], check=True, capture_output=True, text=True)
        addresses = {item.get('local') for interface in json.loads(result.stdout)
                     for item in interface.get('addr_info', [])}
        if address in addresses:
            if not wait_only:
                run(['docker', 'start', *containers], check=True)
            return
        if now() >= deadline:
            raise TimeoutError('Configured bind address is not ready; containers were not started.')
        sleep(1)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--address', required=True)
    parser.add_argument('--container', action='append', default=[])
    parser.add_argument('--wait-only', action='store_true')
    parser.add_argument('--timeout', type=int, default=180)
    args = parser.parse_args()
    start_when_ready(args.address, args.container, args.timeout, wait_only=args.wait_only)
