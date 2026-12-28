import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const electronPath = require('electron');

const res = spawnSync(electronPath, [root], {
  env: { ...process.env, YUNSHANG_SMOKE: '1' },
  encoding: 'utf8',
  timeout: 120000,
  windowsHide: true,
});
const out = `${res.stdout || ''}\n${res.stderr || ''}`.trim();
console.log(out);
const line = out.split(/\r?\n/).find((l) => l.includes('SMOKE_RESULT'));
if (res.status !== 0 || !line || !line.includes('"ok":true')) {
  console.error(`Electron 无头冒烟失败（exit ${res.status}）`);
  process.exit(1);
}
console.log('Electron 无头冒烟通过');
