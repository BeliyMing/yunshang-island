import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const androidDir = path.join(root, 'android');
const env = { ...process.env };

if (!env.JAVA_HOME && fs.existsSync('C:\\Program Files\\Java\\jdk-17.0.18')) {
  env.JAVA_HOME = 'C:\\Program Files\\Java\\jdk-17.0.18';
}
if (!env.ANDROID_HOME && !env.ANDROID_SDK_ROOT) {
  const localSdk = 'C:\\Users\\mmhm\\.qoder\\tmp\\842143a8-tools\\android-sdk';
  if (fs.existsSync(localSdk)) {
    env.ANDROID_HOME = localSdk;
    env.ANDROID_SDK_ROOT = localSdk;
  }
}

const run = (cmd, args, cwd) => {
  const res = spawnSync(cmd, args, { cwd, env, stdio: 'inherit', shell: true });
  if (res.status !== 0) process.exit(res.status ?? 1);
};

run('npx', ['cap', 'sync', 'android'], root);
run('gradlew.bat', ['clean', 'assembleDebug', '--no-daemon', '--console=plain'], androidDir);

const apkSrc = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const outDir = path.join(root, 'release', 'android');
fs.mkdirSync(outDir, { recursive: true });
const apkDst = path.join(outDir, `YunshangIsland-M1-${pkg.version}-debug.apk`);
fs.copyFileSync(apkSrc, apkDst);
console.log(`APK 输出：${apkDst}`);
