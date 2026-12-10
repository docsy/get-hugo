// What a consumer does, from the packed tarball, with the two scripts that
// docs/README.md gives: `npm run install:safe`, then `npm run hugo`. It
// downloads Hugo from GitHub, once for each consumer.

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { hugoVersion } from '../lib.mjs';
import manifest from '../package.json' with { type: 'json' };

const root = path.join(import.meta.dirname, '..');

/**
 * Runs a command line through the system's shell, as an npm script is run.
 *
 * @param {string} command
 * @param {string} cwd
 */
const sh = (command, cwd) =>
  spawnSync(command, { cwd, shell: true, encoding: 'utf8' });

// The real path, which is what the scripts report: a temp folder is reached
// through a link on macOS, and can be by a short name on Windows.
const dir = fs.realpathSync.native(
  fs.mkdtempSync(path.join(tmpdir(), 'get-hugo-test-')),
);
// Retried, since Windows can keep a file that just ran busy for a moment.
test.after(() =>
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }),
);

const packed = sh(`npm pack --pack-destination "${dir}"`, root);
assert.equal(packed.status, 0, `package is packed: ${packed.stderr}`);

// `npm ci` needs a lockfile, and each consumer below has one written by hand:
// these are the tarball's entries in it.
const tarball = `file:../${packed.stdout.trim().split(/\r?\n/).at(-1)}`;
const devDependencies = { [manifest.name]: tarball };
const installed = {
  [`node_modules/${manifest.name}`]: {
    version: manifest.version,
    resolved: tarball,
    dev: true,
  },
};
const lock = { lockfileVersion: 3, requires: true };

/** @param {string} [up] The way from a script's folder to node_modules. */
const hugo = (up = '') => `node ${up}node_modules/@docsy/get-hugo/run-hugo.mjs`;
const installSafe =
  'npm ci --ignore-scripts && node node_modules/@docsy/get-hugo/get.mjs';

// For each consumer: its files, and the folder that its hugo script runs in.
const consumers = {
  'a package alone': {
    files: {
      'package.json': {
        name: 'site',
        scripts: { hugo: hugo(), 'install:safe': installSafe },
        devDependencies,
      },
      'package-lock.json': {
        ...lock,
        packages: { '': { name: 'site', devDependencies }, ...installed },
      },
    },
    from: '.',
  },
  'a workspace, the package being in the root': {
    files: {
      'package.json': {
        name: 'top',
        workspaces: ['site'],
        scripts: { 'install:safe': installSafe },
        devDependencies,
      },
      'site/package.json': { name: 'site', scripts: { hugo: hugo('../') } },
      'package-lock.json': {
        ...lock,
        packages: {
          '': { name: 'top', workspaces: ['site'], devDependencies },
          ...installed,
          'node_modules/site': { resolved: 'site', link: true },
          site: { name: 'site' },
        },
      },
    },
    from: 'site',
  },
};

for (const [title, { files, from }] of Object.entries(consumers)) {
  test(`${title}: install:safe, then hugo`, { timeout: 300_000 }, () => {
    const top = fs.mkdtempSync(path.join(dir, 'consumer-'));
    for (const [file, json] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(top, file)), { recursive: true });
      fs.writeFileSync(path.join(top, file), JSON.stringify(json));
    }

    const install = sh('npm run install:safe', top);
    assert.equal(install.status, 0, `install:safe succeeds: ${install.stderr}`);
    const binary = install.stdout.trim().split(/\r?\n/).at(-1) ?? '';
    assert.ok(fs.existsSync(binary), 'last line printed is the path of a file');
    assert.ok(
      binary.startsWith(path.join(top, 'node_modules/.cache') + path.sep),
      "binary is in the cache of the consumer's node_modules",
    );

    const run = sh('npm run hugo -- version', path.join(top, from));
    assert.equal(run.status, 0, `hugo script succeeds: ${run.stderr}`);
    assert.ok(
      run.stdout.includes(`hugo v${hugoVersion()}-`),
      `Hugo is of the package's version: ${run.stdout}`,
    );
  });
}
