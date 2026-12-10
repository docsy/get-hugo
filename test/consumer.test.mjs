// What a consumer does, from the packed tarball: an install with scripts
// ignored, a get, a run. It downloads Hugo from GitHub, once for each consumer.

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { hugoVersion } from '../lib.mjs';

const root = path.join(import.meta.dirname, '..');

/**
 * Runs a command line through the system's shell, as an npm script is run.
 *
 * @param {string} command
 * @param {string} cwd
 */
const sh = (command, cwd) =>
  spawnSync(command, { cwd, shell: true, encoding: 'utf8' });

const dir = fs.realpathSync.native(
  fs.mkdtempSync(path.join(tmpdir(), 'get-hugo-test-')),
);
test.after(() =>
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }),
);

const packed = sh(`npm pack --pack-destination "${dir}"`, root);
assert.equal(packed.status, 0, `package is packed: ${packed.stderr}`);
const tarball = path.join(
  dir,
  packed.stdout.trim().split(/\r?\n/).at(-1) ?? '',
);

// For each consumer: its files, and the folder that its scripts run in.
const consumers = {
  'a package alone': {
    files: { 'package.json': { name: 'site', private: true } },
    from: '.',
  },
  'a workspace, the package being in the root': {
    files: {
      'package.json': { private: true, workspaces: ['site'] },
      'site/package.json': { name: 'site', private: true },
    },
    from: 'site',
  },
};

for (const [title, { files, from }] of Object.entries(consumers)) {
  test(`${title}: install, get and run`, { timeout: 300_000 }, () => {
    const top = fs.mkdtempSync(path.join(dir, 'consumer-'));
    for (const [file, json] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(top, file)), { recursive: true });
      fs.writeFileSync(path.join(top, file), JSON.stringify(json));
    }
    const cwd = path.join(top, from);
    const scripts = path.join(
      path.relative(cwd, top),
      'node_modules/@docsy/get-hugo',
    );

    const install = sh(
      `npm install --save-dev --ignore-scripts --no-audit --no-fund "${tarball}"`,
      top,
    );
    assert.equal(install.status, 0, `package is installed: ${install.stderr}`);

    const early = sh(`node ${path.join(scripts, 'run-hugo.mjs')} version`, cwd);
    assert.equal(early.status, 1, 'run-hugo before a get fails');
    assert.match(early.stderr, /get\.mjs/, 'failure says what to run');

    const get = sh(`node ${path.join(scripts, 'get.mjs')}`, cwd);
    assert.equal(get.status, 0, `get succeeds: ${get.stderr}`);
    const hugo = get.stdout.trim();
    assert.ok(fs.existsSync(hugo), 'get prints the path of a file');
    assert.ok(
      hugo.startsWith(path.join(top, 'node_modules/.cache') + path.sep),
      "binary is in the cache of the consumer's node_modules",
    );

    const run = sh(`node ${path.join(scripts, 'run-hugo.mjs')} version`, cwd);
    assert.equal(run.status, 0, `run-hugo succeeds: ${run.stderr}`);
    assert.ok(
      run.stdout.startsWith(`hugo v${hugoVersion()}-`),
      `Hugo is of the package's version: ${run.stdout}`,
    );
  });
}
