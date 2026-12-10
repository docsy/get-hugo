// @ts-check
// Usage: node run-hugo.mjs [HUGO_ARGS]
//
// Runs the Hugo of this package's version, which get.mjs fetches, and no other.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { hugoPath, hugoVersion, name } from './lib.mjs';

/**
 * @param {string[]} lines
 * @returns {never}
 */
function fail(...lines) {
  console.error(`${name}: ${lines.join('\n')}`);
  process.exit(1);
}

let hugo;
try {
  hugo = hugoPath();
} catch (error) {
  fail(/** @type {Error} */ (error).message);
}
if (!fs.existsSync(hugo)) {
  const get = path.relative('', path.join(import.meta.dirname, 'get.mjs'));
  fail(
    `Hugo ${hugoVersion()} has not been fetched.`,
    `Missing: ${hugo}`,
    `To fetch it, run: node ${get}`,
  );
}

const child = spawn(hugo, process.argv.slice(2), { stdio: 'inherit' });

// A supervisor may signal this process alone, and Hugo would outlive it.
// Windows has no signals to relay: a console event reaches Hugo by itself.
/** @type {NodeJS.Signals[]} */
const relayed =
  process.platform === 'win32' ? [] : ['SIGINT', 'SIGTERM', 'SIGHUP'];
for (const signal of relayed) process.on(signal, () => child.kill(signal));

child.on('error', (error) => {
  throw error;
});
child.on('exit', (status, signal) => {
  if (signal) {
    // End as Hugo did, which the relay's own listener would prevent.
    process.removeAllListeners(signal);
    process.kill(process.pid, signal);
  }
  process.exit(status ?? 1);
});
