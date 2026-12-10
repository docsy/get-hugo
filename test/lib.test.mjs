import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';

import { hugoPath, hugoVersion, pickArchive } from '../lib.mjs';
import manifest from '../package.json' with { type: 'json' };

test("the manifest's version gives Hugo's version", () => {
  assert.match(hugoVersion(), /^\d+\.\d+\.\d+$/, 'Hugo version is X.Y.Z');
  assert.ok(
    manifest.version.startsWith(hugoVersion()),
    'manifest version starts with Hugo version',
  );
});

test('a plain version and a fix each give Hugo version', () => {
  assert.equal(
    hugoVersion('0.160.1'),
    '0.160.1',
    'plain version is Hugo version',
  );
  assert.equal(
    hugoVersion('0.160.1-patch.2'),
    '0.160.1',
    'fix has the Hugo version that precedes its hyphen',
  );
});

test('a version of any other form fails', () => {
  for (const version of [
    '0.160',
    'v0.160.1',
    '0.160.1-2',
    '0.160.1-rc.1',
    '0.160.1-patch.x',
    '0.160.1-patch.1.2',
    '0.160.1+1',
  ]) {
    assert.throws(
      () => hugoVersion(version),
      /X\.Y\.Z/,
      `${version} is refused`,
    );
  }
});

test('the manifest declares no bin and no lifecycle script', () => {
  assert.equal('bin' in manifest, false, 'manifest has no bin');
  const lifecycle = ['preinstall', 'install', 'postinstall', 'prepare'];
  assert.deepEqual(
    Object.keys(manifest.scripts).filter((name) => lifecycle.includes(name)),
    [],
    'manifest has no lifecycle script',
  );
});

test(
  'a pushed tag is v and the manifest version',
  { skip: process.env.GITHUB_REF_TYPE !== 'tag' && 'not run for a pushed tag' },
  () => {
    assert.equal(
      process.env.GITHUB_REF_NAME,
      `v${manifest.version}`,
      'tag names manifest version',
    );
  },
);

test('Hugo is kept in the cache of the nearest node_modules folder above', () => {
  const kept = (/** @type {string} */ from) =>
    path.relative('/site', path.dirname(hugoPath('1.2.3', from)));
  assert.equal(
    kept('/site/node_modules/@docsy/get-hugo'),
    path.normalize('node_modules/.cache/@docsy/get-hugo/1.2.3'),
    'cache is in the node_modules that holds the package',
  );
  assert.equal(
    kept('/site/node_modules/a/node_modules/@docsy/get-hugo'),
    path.normalize('node_modules/a/node_modules/.cache/@docsy/get-hugo/1.2.3'),
    'cache is in the nearest of two node_modules',
  );
  assert.throws(
    () => hugoPath('1.2.3', '/site/get-hugo'),
    /not in a node_modules folder/,
    'package outside node_modules is refused',
  );
});

// Asset names of Hugo's releases, as read on 2026-12-10: 0.160.1's standard
// edition, less the BSDs.
const assets = [
  'hugo_0.160.1_Linux-64bit.tar.gz',
  'hugo_0.160.1_darwin-universal.pkg',
  'hugo_0.160.1_linux-amd64.deb',
  'hugo_0.160.1_linux-amd64.tar.gz',
  'hugo_0.160.1_linux-arm.tar.gz',
  'hugo_0.160.1_linux-arm64.deb',
  'hugo_0.160.1_linux-arm64.tar.gz',
  'hugo_0.160.1_windows-amd64.zip',
  'hugo_0.160.1_windows-arm64.zip',
  'hugo_extended_0.160.1_linux-amd64.tar.gz',
];

test("a system's archive is found among a release's assets", () => {
  const pick = (/** @type {string} */ platform, /** @type {string} */ arch) =>
    pickArchive(assets, '0.160.1', { platform, arch });
  assert.equal(pick('linux', 'x64'), 'hugo_0.160.1_linux-amd64.tar.gz');
  assert.equal(pick('linux', 'arm64'), 'hugo_0.160.1_linux-arm64.tar.gz');
  assert.equal(pick('win32', 'x64'), 'hugo_0.160.1_windows-amd64.zip');
  assert.equal(pick('win32', 'arm64'), 'hugo_0.160.1_windows-arm64.zip');
  assert.equal(pick('darwin', 'arm64'), 'hugo_0.160.1_darwin-universal.pkg');
  assert.equal(pick('darwin', 'x64'), 'hugo_0.160.1_darwin-universal.pkg');
});

test("on macOS, the architecture's archive comes before the universal one", () => {
  assert.equal(
    pickArchive([...assets, 'hugo_0.160.1_darwin-arm64.tar.gz'], '0.160.1', {
      platform: 'darwin',
      arch: 'arm64',
    }),
    'hugo_0.160.1_darwin-arm64.tar.gz',
  );
});

test('a system that the release has no archive for fails, with what was looked for', () => {
  assert.throws(
    () =>
      pickArchive(assets, '0.160.1', { platform: 'linux', arch: 'riscv64' }),
    /hugo_0\.160\.1_linux-riscv64\.tar\.gz/,
    'failure names the archive looked for',
  );
});
