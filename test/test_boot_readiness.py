import importlib.util
import json
import pathlib
import types
import unittest

spec = importlib.util.spec_from_file_location('readiness', pathlib.Path(__file__).resolve().parents[1] / 'scripts' / 'start-after-tailscale.py')
readiness = importlib.util.module_from_spec(spec)
spec.loader.exec_module(readiness)


class BootReadinessTests(unittest.TestCase):
    def test_docker_prestart_only_waits_and_never_calls_docker(self):
        calls = []
        def run(command, **kwargs):
            calls.append(command)
            return types.SimpleNamespace(stdout='[{"addr_info":[{"local":"100.116.82.3"}]}]')
        readiness.start_when_ready('100.116.82.3', [], run=run, wait_only=True)
        self.assertEqual(calls, [['ip', '-j', 'address', 'show']])

    def test_delayed_address_does_not_start_docker_early(self):
        calls, ticks = [], [0]
        def run(command, **kwargs):
            calls.append(command)
            return types.SimpleNamespace(stdout=json.dumps([{'addr_info': [{'local': '100.116.82.3'}] if ticks[0] >= 2 else []}]))
        def sleep(seconds):
            ticks[0] += seconds
        readiness.start_when_ready('100.116.82.3', ['orp-live-openrustplus-1'], run=run, now=lambda: ticks[0], sleep=sleep)
        self.assertEqual([call[0] for call in calls], ['ip', 'ip', 'ip', 'docker'])
        self.assertEqual(ticks[0], 2)

    def test_absent_address_times_out_without_starting_containers(self):
        calls, ticks = [], [0]
        def run(command, **kwargs):
            calls.append(command)
            return types.SimpleNamespace(stdout='[]')
        def sleep(seconds):
            ticks[0] += seconds
        with self.assertRaises(TimeoutError):
            readiness.start_when_ready('100.116.82.3', ['orp-live-openrustplus-1'], timeout=2, run=run, now=lambda: ticks[0], sleep=sleep)
        self.assertTrue(all(call[0] == 'ip' for call in calls))

    def test_invalid_inputs_never_execute_commands(self):
        def unexpected(*args, **kwargs):
            self.fail('Unexpected command')
        for address, containers in [('not-an-ip', ['app']), ('100.116.82.3', ['--all']), ('100.116.82.3', [])]:
            with self.assertRaises(ValueError):
                readiness.start_when_ready(address, containers, run=unexpected)


if __name__ == '__main__':
    unittest.main()
