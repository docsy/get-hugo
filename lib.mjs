// @ts-check
// This module is what get.mjs and run-hugo.mjs share: which Hugo the package is
// for, where it keeps it, and how it fetches it.
//
// - name: the name of the package, for its messages
// - hugoVersion(version?): the version of Hugo, from that of the package
// - hugoPath(version?, from?): where that Hugo is kept
// - pickArchive(names, version, system?): the archive of a release for a system
// - getHugo(options?): puts Hugo in the cache, and returns its path
//
// The version in package.json is the only place that names a Hugo version. For
// why Hugo is kept in node_modules and what the download is checked against,
// see docs/README.md.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import manifest from './package.json' with { type: 'json' };

export const { name } = manifest;

/**
 * Hugo's version, from the package's: X.Y.Z as it is, and X.Y.Z-patch.N, which
 * is fix N of the package for Hugo X.Y.Z.
 *
 * @param {string} [version]
 */
export function hugoVersion(version = manifest.version) {
  const hugo = /^(\d+\.\d+\.\d+)(-patch\.\d+)?$/.exec(version)?.[1];
  if (!hugo) {
    throw new Error(`version ${version} is neither X.Y.Z nor X.Y.Z-patch.N`);
  }
  return hugo;
}

/**
 * Where Hugo `version` is kept: in the cache of the nearest node_modules folder
 * above `from`. For this file, that is the folder that holds the package.
 *
 * @param {string} [version]
 * @param {string} [from]
 */
export function hugoPath(version = hugoVersion(), from = import.meta.dirname) {
  let dir = from;
  while (path.basename(dir) !== 'node_modules') {
    const up = path.dirname(dir);
    if (up === dir) throw new Error(`${from} is not in a node_modules folder`);
    dir = up;
  }
  return path.join(
    dir,
    '.cache',
    name,
    version,
    process.platform === 'win32' ? 'hugo.exe' : 'hugo',
  );
}

/**
 * The archive of Hugo `version` for a system, among the `names` of the
 * release's assets. The system is named as Hugo does, which differs from Node
 * for win32 and x64. On macOS, the universal archive is taken when the
 * machine's architecture has none. Of two archives for a system, a tar.gz comes
 * before a zip, and a zip before a macOS installer package.
 *
 * @param {string[]} names
 * @param {string} version
 * @param {{ platform: string, arch: string }} [system]
 */
export function pickArchive(names, version, { platform, arch } = process) {
  const os = platform === 'win32' ? 'windows' : platform;
  const systems = [`${os}-${arch === 'x64' ? 'amd64' : arch}`];
  if (os === 'darwin') systems.push('darwin-universal');
  const wanted = systems.flatMap((system) =>
    ['.tar.gz', '.zip', '.pkg'].map(
      (type) => `hugo_${version}_${system}${type}`,
    ),
  );
  const archive = wanted.find((asset) => names.includes(asset));
  if (!archive) {
    throw new Error(
      `Hugo ${version}'s release has none of: ${wanted.join(', ')}`,
    );
  }
  return archive;
}

/**
 * The bytes at `url`. A request that fails is made again after each of `waits`,
 * in seconds; the last failure is the one thrown.
 *
 * @param {string} url
 * @param {number[]} waits
 */
async function download(url, waits) {
  for (let failures = 0; ; failures++) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      const { message, cause } = /** @type {Error & { cause?: Error }} */ (
        error
      );
      const why = `${url}: ${cause?.message ?? message}`;
      if (failures === waits.length) throw new Error(why);
      console.error(`${name}: ${why}; again in ${waits[failures]} s`);
      await sleep(waits[failures] * 1000);
    }
  }
}

/**
 * Puts the package's Hugo in the cache, unless it is there already: unpacked
 * from the archive that its release has for this system, once the archive
 * matches its SHA-256 in the release's checksums file. Returns the binary's
 * path.
 *
 * @param {object} [options] What the tests replace.
 * @param {string} [options.version]
 * @param {string} [options.target]
 * @param {string} [options.base]
 * @param {number[]} [options.waits]
 */
export async function getHugo({
  version = hugoVersion(),
  target = hugoPath(version),
  base = `https://github.com/gohugoio/hugo/releases/download/v${version}`,
  waits = [2, 5, 10],
} = {}) {
  if (fs.existsSync(target)) return target;

  const listed = await download(`${base}/hugo_${version}_checksums.txt`, waits);
  // Each line is a SHA-256, two spaces, and the name of an asset.
  const sums = new Map(
    listed
      .toString()
      .split('\n')
      .map((line) => {
        const [sha256, asset] = line.split(/\s+/);
        return [asset, sha256];
      }),
  );
  const archive = pickArchive([...sums.keys()], version);
  const bytes = await download(`${base}/${archive}`, waits);
  if (createHash('sha256').update(bytes).digest('hex') !== sums.get(archive)) {
    throw new Error(
      `${archive} does not match its SHA-256 in the release's checksums file`,
    );
  }

  // Unpacked in the binary's own folder, so that the binary appears there whole
  // or not at all.
  const dir = path.dirname(target);
  const binary = path.basename(target);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(dir, 'tmp.'));
  try {
    fs.writeFileSync(path.join(tmp, archive), bytes);
    // A macOS .pkg holds its files under Payload. On Windows, the system's own
    // tar: it reads zip, and a tar earlier on PATH (Git's) may not.
    const pkg = archive.endsWith('.pkg');
    const unpack = pkg
      ? spawnSync('/usr/sbin/pkgutil', ['--expand-full', archive, 'pkg'], {
          cwd: tmp,
        })
      : spawnSync(
          process.platform === 'win32'
            ? path.join(
                process.env.SystemRoot ?? 'C:/Windows',
                'System32/tar.exe',
              )
            : 'tar',
          ['-xf', archive, binary],
          { cwd: tmp },
        );
    if (unpack.status !== 0) {
      throw new Error(
        `could not unpack ${archive}: ${unpack.error?.message ?? unpack.stderr}`,
      );
    }
    fs.renameSync(path.join(tmp, pkg ? 'pkg/Payload' : '', binary), target);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return target;
}
