import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findBrowser } from '../public/tools/rustplus-config.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const browser = process.env.ORP_TEST_CHROME || findBrowser();
if (!browser) throw new Error('Chrome or Edge is required for browser verification. Set ORP_TEST_CHROME to its executable path.');
execFileSync(process.execPath, ['--test', join(root, 'test', 'rustplus-config.test.js')], {
  cwd: root, stdio: 'inherit', env: { ...process.env, ORP_TEST_CHROME: browser },
});
