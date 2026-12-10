import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import manifest from '../package.json' with { type: 'json' };

const root = path.join(import.meta.dirname, '..');
const windows = process.platform === 'win32';

/**
 * A folder with the package in its node_modules, at `version`, and a stand-in
 * Hugo in the cache for each of `cached`: Node itself, so that a test's
 * arguments say what "Hugo" does.
 *
 * @param {import('node:test').TestContext} t
 * @param {string} version
 * @param {string[]} cached
 */
function consumer(t, version, cached) {
  const dir = fs.realpathSync.native(
    fs.mkdtempSync(path.join(tmpdir(), 'get-hugo-test-')),
  );
  t.after(() =>
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }),
  );

  const installed = path.join(dir, 'node_modules', manifest.name);
  fs.mkdirSync(installed, { recursive: true });
  for (const file of ['lib.mjs', 'run-hugo.mjs']) {
    fs.copyFileSync(path.join(root, file), path.join(installed, file));
  }
  fs.writeFileSync(
    path.join(installed, 'package.json'),
    JSON.stringify({ ...manifest, version }),
  );

  for (const hugoVersion of cached) {
    const hugo = path.join(
      dir,
      'node_modules/.cache',
      manifest.name,
      hugoVersion,
      windows ? 'hugo.exe' : 'hugo',
    );
    fs.mkdirSync(path.dirname(hugo), { recursive: true });
    if (windows) fs.copyFileSync(process.execPath, hugo);
    else fs.symlinkSync(process.execPath, hugo);
  }

  const script = path.join(installed, 'run-hugo.mjs');
  return {
    dir,
    script,
    run: (/** @type {string[]} */ ...args) =>
      spawnSync(process.execPath, [script, ...args], {
        cwd: dir,
        encoding: 'utf8',
      }),
  };
}

test('Hugo runs with the arguments given, and its exit status comes through', (t) => {
  const { run } = consumer(t, '1.2.3', ['1.2.3']);

  const printed = run('-p', '6 * 7');
  assert.equal(printed.stdout, '42\n', 'arguments reach Hugo');
  assert.equal(printed.status, 0, 'status of a Hugo that succeeds is 0');
  assert.equal(
    run('-e', 'process.exit(7)').status,
    7,
    "status of a Hugo that fails is Hugo's",
  );
});

test('with no Hugo in the cache, run-hugo fails and says what to run', (t) => {
  const { run } = consumer(t, '1.2.3', []);

  const { status, stdout, stderr } = run('-p', '6 * 7');
  assert.equal(status, 1, 'status is 1');
  assert.equal(stdout, '', 'nothing is run');
  assert.match(
    stderr,
    /Hugo 1\.2\.3 has not been fetched/,
    'failure names the version',
  );
  assert.ok(
    stderr.includes(
      `node ${path.normalize('node_modules/@docsy/get-hugo/get.mjs')}`,
    ),
    'failure says what to run',
  );
});

test("another version's Hugo is not run", (t) => {
  const { run } = consumer(t, '1.2.4', ['1.2.3']);

  const { status, stdout, stderr } = run('-p', '6 * 7');
  assert.equal(status, 1, 'status is 1');
  assert.equal(stdout, '', 'nothing is run');
  assert.match(
    stderr,
    /Hugo 1\.2\.4 has not been fetched/,
    'failure names the version',
  );
});

test('a fix of the package runs the Hugo of the version that it fixes', (t) => {
  const { run } = consumer(t, '1.2.3-patch.1', ['1.2.3']);

  assert.equal(run('-p', '6 * 7').stdout, '42\n', 'Hugo 1.2.3 is run');
});

test(
  'a signal sent to run-hugo reaches Hugo',
  { skip: windows && 'Windows has no signals to relay' },
  async (t) => {
    const { dir, script } = consumer(t, '1.2.3', ['1.2.3']);

    // The stand-in ends by itself, should a broken relay leave it behind.
    const hugo =
      "process.on('SIGTERM', () => process.exit(42));" +
      "console.log('ready'); setTimeout(() => {}, 20_000)";
    const child = spawn(process.execPath, [script, '-e', hugo], {
      cwd: dir,
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    await once(child.stdout, 'data');
    child.kill('SIGTERM');
    const [status] = await once(child, 'exit');

    assert.equal(status, 42, "status is that of Hugo's own end on the signal");
  },
);
