import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { getHugo } from '../lib.mjs';

const version = '1.2.3';
const windows = process.platform === 'win32';
const binary = windows ? 'hugo.exe' : 'hugo';
const content = 'a stand-in for Hugo';
const checksums = `hugo_${version}_checksums.txt`;
// What this system's get asks a release for, written out apart from the code.
const archive =
  `hugo_${version}_${windows ? 'windows' : process.platform}-` +
  `${process.arch === 'x64' ? 'amd64' : process.arch}` +
  (windows ? '.zip' : '.tar.gz');

/**
 * A release with one archive, served locally: `options` for a getHugo() that
 * fetches it into an empty folder, and the `requests` made so far.
 *
 * @param {import('node:test').TestContext} t
 * @param {object} [how]
 * @param {(bytes: Buffer) => Buffer} [how.served] What is served as the archive.
 * @param {string} [how.listed] The one name in the checksums file.
 * @param {number} [how.failures] How many requests fail before one succeeds.
 */
async function release(t, { served, listed = archive, failures = 0 } = {}) {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'get-hugo-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  fs.writeFileSync(path.join(dir, binary), content);
  const tar = windows
    ? path.join(process.env.SystemRoot ?? 'C:/Windows', 'System32/tar.exe')
    : 'tar';
  const packed = spawnSync(tar, ['-a', '-cf', archive, binary], { cwd: dir });
  assert.equal(packed.status, 0, 'stand-in archive is packed');
  const bytes = fs.readFileSync(path.join(dir, archive));
  const sha256 = createHash('sha256').update(bytes).digest('hex');

  /** @type {Record<string, string | Buffer>} */
  const files = {
    [`/${archive}`]: served ? served(bytes) : bytes,
    [`/${checksums}`]: `${sha256}  ${listed}\n`,
  };
  /** @type {string[]} */
  const requests = [];
  const server = createServer((request, response) => {
    const url = request.url ?? '';
    requests.push(url);
    if (failures-- > 0) response.statusCode = 503;
    else if (!(url in files)) response.statusCode = 404;
    response.end(response.statusCode === 200 ? files[url] : undefined);
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });

  const { port } = /** @type {import('node:net').AddressInfo} */ (
    server.address()
  );
  return {
    options: {
      version,
      target: path.join(dir, 'cache', binary),
      base: `http://127.0.0.1:${port}`,
      waits: [0, 0],
    },
    requests,
  };
}

test('get puts the binary in the cache, and a second get makes no request', async (t) => {
  const { options, requests } = await release(t);

  assert.equal(
    await getHugo(options),
    options.target,
    'binary path is returned',
  );
  assert.equal(
    fs.readFileSync(options.target, 'utf8'),
    content,
    "binary is the archive's",
  );
  assert.deepEqual(
    fs.readdirSync(path.dirname(options.target)),
    [binary],
    'binary is alone in its folder',
  );
  assert.deepEqual(
    requests,
    [`/${checksums}`, `/${archive}`],
    'first get asks for the checksums, then the archive',
  );

  assert.equal(
    await getHugo(options),
    options.target,
    'binary path is returned again',
  );
  assert.equal(requests.length, 2, 'second get makes no request');
});

test('an archive with one byte changed is refused, and no binary appears', async (t) => {
  const { options } = await release(t, {
    served: (bytes) => {
      const changed = Buffer.from(bytes);
      changed[changed.length - 1] ^= 1;
      return changed;
    },
  });

  await assert.rejects(
    getHugo(options),
    /SHA-256/,
    'changed archive is refused',
  );
  assert.equal(fs.existsSync(options.target), false, 'binary is absent');
});

test('a request that fails once is made again', async (t) => {
  const { options, requests } = await release(t, { failures: 1 });

  assert.equal(
    await getHugo(options),
    options.target,
    'binary path is returned',
  );
  assert.equal(requests.length, 3, 'failed request is made a second time');
});

test('a request that keeps failing ends in a failure that names the cause', async (t) => {
  const { options, requests } = await release(t, { failures: Infinity });

  await assert.rejects(
    getHugo(options),
    new RegExp(`${checksums}: HTTP 503`),
    'failure names the URL and the status',
  );
  assert.equal(
    requests.length,
    3,
    'request is made once for each wait, and once more',
  );
  assert.equal(fs.existsSync(options.target), false, 'binary is absent');
});

test('get.mjs refuses an argument', () => {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [path.join(import.meta.dirname, '../get.mjs'), '0.160.1'],
    { encoding: 'utf8' },
  );
  assert.equal(status, 1, 'status is 1');
  assert.equal(stdout, '', 'no path is printed');
  assert.match(stderr, /takes no argument/, 'failure says why');
});

test('a release with no archive for the system fails, with what was looked for', async (t) => {
  const { options, requests } = await release(t, {
    listed: `hugo_${version}_plan9-amd64.tar.gz`,
  });

  await assert.rejects(
    getHugo(options),
    new RegExp(`has none of: .*${archive.replaceAll('.', '\\.')}`),
    'failure names the archive looked for',
  );
  assert.deepEqual(requests, [`/${checksums}`], 'no archive is asked for');
});
