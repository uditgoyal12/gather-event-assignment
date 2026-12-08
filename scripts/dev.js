import { spawn, spawnSync } from 'node:child_process';

const node = process.execPath;
const built = spawnSync(node, ['scripts/build.js'], { stdio: 'inherit' });
if (built.status !== 0) process.exit(built.status || 1);

const children = [
  spawn(node, ['scripts/build.js', '--watch'], { stdio: 'inherit' }),
  spawn(node, ['--env-file-if-exists=.env', '--watch', 'server/index.js'], { stdio: 'inherit' }),
];
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  process.exitCode = code;
}
for (const child of children) {
  child.on('exit', code => stop(code || 0));
  child.on('error', error => { console.error(error); stop(1); });
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
