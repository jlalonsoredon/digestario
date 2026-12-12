// Fails if the release build pulls in libraries that send data to third parties
// (spec 2, SC-004; constitution I). Run after `npx expo prebuild` has generated android/.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

const FORBIDDEN = /mlkit|play-services|firebase|datatransport/i;
const androidDir = path.resolve('android');

if (!existsSync(androidDir)) {
  console.error('android/ does not exist: run `npx expo prebuild --platform android` first.');
  process.exit(2);
}

const gradlew = path.join(androidDir, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');
// The release classpath is what ships; another configuration can be passed to test this script.
const configuration = process.argv[2] ?? 'releaseRuntimeClasspath';
const args = [':app:dependencies', '--configuration', configuration, '-q'];
const options = { cwd: androidDir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 };
const result =
  process.platform === 'win32'
    ? spawnSync('cmd.exe', ['/d', '/c', gradlew, ...args], options)
    : spawnSync(gradlew, args, options);

if (result.status !== 0) {
  console.error(result.stderr || result.stdout);
  console.error('Gradle failed; dependencies were not checked.');
  process.exit(2);
}

const offending = [
  ...new Set(
    result.stdout
      .split(/\r?\n/)
      .filter((line) => FORBIDDEN.test(line))
      .map((line) => line.replace(/^[\s|+\\-]+/, '').trim()),
  ),
];

if (offending.length > 0) {
  console.error(`Forbidden dependencies in ${configuration}:`);
  for (const line of offending) console.error(`  ${line}`);
  process.exit(1);
}

console.log(`OK: no ML Kit, Play Services, Firebase or datatransport in ${configuration}.`);
