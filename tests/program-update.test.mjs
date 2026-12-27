import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { packageFrom, download, programUpdater, acknowledge } from '../desktop/program-update.cjs';

const prefix = 'https://github.com/gouluanjiang/azurlane-l2d-gallery/releases/';
const bytes = Buffer.from('portable fixture');
const file = 'azurlane-l2d-gallery-1.8.7-win-x64.zip';
const json = {
  tag_name: 'v1.8.7',
  html_url: prefix + 'tag/v1.8.7',
  draft: false,
  prerelease: false,
  assets: [
    {
      name: file,
      state: 'uploaded',
      browser_download_url: prefix + 'download/v1.8.7/' + file,
      size: bytes.length,
      digest: 'sha256:' + createHash('sha256').update(bytes).digest('hex')
    }
  ]
};
const asset = packageFrom(json, '1.8.6');
const setup = t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gallery-program-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
};
test('install only the exact newer stable Windows package with a GitHub SHA-256', () => {
  assert.equal(asset.version, '1.8.7');
  for (const v of ['1.8.7', '1.9.0']) assert.equal(packageFrom(json, v), null);
  for (const change of [{ draft: true }, { prerelease: true }, { tag_name: 'v1.8.7-beta' }])
    assert.equal(packageFrom({ ...json, ...change }, '1.8.6'), null);
  const a = json.assets[0];
  for (const change of [
    { html_url: prefix + 'tag/v1.8.8' },
    { assets: [] },
    { assets: [a, a] },
    ...[
      { size: Infinity },
      { size: 0 },
      { size: 600 * 1024 * 1024 },
      { name: 'other.zip' },
      { digest: undefined },
      { digest: 'sha256:abc' },
      { browser_download_url: 'https://github.com/other/repo/file.zip' },
      { state: 'open' }
    ].map(patch => ({ assets: [{ ...a, ...patch }] }))
  ])
    assert.throws(() => packageFrom({ ...json, ...change }, '1.8.6'));
});
test('stream a verified release through the GitHub asset redirect without credentials', async t => {
  const dest = path.join(setup(t), 'download.zip'),
    urls = [],
    percentages = [];
  const cdn = 'https://release-assets.githubusercontent.com/github-production-release-asset/asset?sig=fixture';
  await download(asset, dest, {
    signal: new AbortController().signal,
    progress: p => percentages.push(p),
    fetchImpl: async (url, options) => {
      urls.push(url);
      assert.equal(options.redirect, 'manual');
      assert.equal(options.credentials, 'omit');
      return urls.length === 1 ? Response.redirect(cdn, 302) : new Response(bytes);
    }
  });
  assert.deepEqual(urls, [asset.url, cdn]);
  assert.equal(percentages.at(-1), 100);
  assert.deepEqual(fs.readFileSync(dest), bytes);
});
test('an unsafe redirect, bad checksum, aborted, oversized or truncated response cannot be installed', async t => {
  const root = setup(t);
  for (const url of [
    'http://release-assets.githubusercontent.com/x',
    'https://other.example/x',
    'https://release-assets.githubusercontent.com.attacker.example/x',
    'https://name@release-assets.githubusercontent.com/x'
  ]) {
    let calls = 0;
    await assert.rejects(
      download(asset, path.join(root, 'absent'), {
        fetchImpl: async () => {
          calls++;
          return Response.redirect(url, 302);
        },
        progress() {},
        signal: new AbortController().signal
      }),
      /地址异常/
    );
    assert.equal(calls, 1);
  }
  for (const [i, data] of [
    Buffer.alloc(bytes.length),
    bytes.subarray(1),
    Buffer.alloc(bytes.length + 1),
    bytes
  ].entries()) {
    const controller = new AbortController();
    if (i === 3) controller.abort();
    await assert.rejects(
      download(asset, path.join(root, String(i)), {
        fetchImpl: async () => new Response(data),
        progress() {},
        signal: controller.signal
      }),
      /校验|大小|abort/i
    );
  }
});
test('manual checks expose only version and size, and a busy sync blocks installation', async t => {
  let checks = 0;
  const service = programUpdater({
    root: setup(t),
    version: '1.8.6',
    blocked: () => true,
    fetchImpl: async () => {
      checks++;
      return Response.json(json);
    }
  });
  assert.deepEqual(await service.check(), { version: '1.8.7', size: bytes.length });
  await assert.rejects(service.install(asset.version), /稍后重试/);
  assert.equal(checks, 1);
});
test('startup acknowledgment is confined to the current installation job', t => {
  const root = setup(t),
    token = randomUUID(),
    dir = path.join(root, '.l2d-upgrade-' + token);
  fs.mkdirSync(dir);
  acknowledge(root, token, '1.8.7');
  assert.equal(fs.existsSync(path.join(dir, 'started')), false);
  fs.writeFileSync(path.join(dir, 'install'), '1');
  acknowledge(root, '../' + token, '1.8.7');
  assert.equal(fs.existsSync(path.join(dir, 'started')), false);
  acknowledge(root, token, '1.8.7');
  assert.equal(fs.readFileSync(path.join(dir, 'started'), 'utf8'), '1.8.7');
});
