// Build on the target Mac. Only the read-only seed catalog belongs in the signed bundle.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { desktopHtml } from './gallery-html.cjs';
import batch from './tryout/batch.cjs';

const root = path.resolve(import.meta.dirname, '..');
const productName = '碧蓝航线图鉴';
const require = createRequire(import.meta.url);

export function stageMacApp(dir) {
  const manifest = {
    name: 'azurlane-l2d-desktop',
    productName,
    version: require('../package.json').version,
    type: 'module',
    main: 'desktop/main.cjs',
    private: true,
    galleryTryout: batch.fullRelease
  };
  const copy = (file, filter) => fs.cpSync(path.join(root, file), path.join(dir, file), { recursive: true, filter });
  copy('desktop', file => {
    const name = path.basename(file);
    if (fs.statSync(file).isDirectory()) return name === 'desktop' || name === 'tryout';
    return /\.(cjs|js|css|html|png|json)$/.test(name) || name === 'library.mjs';
  });
  for (const file of [
    'scripts/lib',
    'scripts/check-updates.mjs',
    'scripts/sync.mjs',
    'data/catalog.json',
    'data/skins-data.js',
    'update-config.json'
  ])
    copy(file);
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  fs.writeFileSync(path.join(dir, 'index.html'), desktopHtml(html));
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(manifest));
  return manifest;
}

function macIcon(work) {
  const set = path.join(work, 'gallery.iconset');
  const icon = path.join(work, 'gallery.icns');
  fs.mkdirSync(set);
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const file = path.join(set, `icon_${size}x${size}${scale === 2 ? '@2x' : ''}.png`);
      execFileSync('/usr/bin/sips', ['-Z', String(size * scale), path.join(root, 'desktop/icon.png'), '--out', file]);
    }
  }
  execFileSync('/usr/bin/iconutil', ['-c', 'icns', set, '-o', icon]);
  return icon;
}

export async function buildMac() {
  if (process.platform !== 'darwin') throw new Error('请在 macOS 上构建 Mac 桌面版');
  const { packager } = await import('@electron/packager');
  const dist = path.join(root, 'dist');
  fs.mkdirSync(dist, { recursive: true });
  const work = fs.mkdtempSync(path.join(dist, '.mac-build-'));
  try {
    const dir = path.join(work, 'app');
    const manifest = stageMacApp(dir);
    console.log(`正在打包 ${productName}（macOS ${process.arch}）…`);
    const [output] = await packager({
      dir,
      out: work,
      platform: 'darwin',
      arch: process.arch,
      name: productName,
      appVersion: manifest.version,
      appBundleId: 'com.github.gouluanjiang.azurlane-l2d-gallery',
      appCategoryType: 'public.app-category.entertainment',
      electronVersion: require('electron/package.json').version,
      download: { checksums: require('electron/checksums.json'), cacheRoot: process.env.electron_config_cache },
      icon: macIcon(work),
      asar: false,
      prune: false,
      quiet: true
    });
    const bundle = path.join(output, `${productName}.app`);
    // Ad-hoc signing for local use, with no developer account or signing certificate.
    execFileSync('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', bundle], { stdio: 'pipe' });
    execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', bundle]);
    const destination = path.join(dist, `${productName}.app`);
    fs.rmSync(destination, { recursive: true, force: true });
    fs.renameSync(bundle, destination);
    console.log(`已构建 macOS ${process.arch} 版 ${manifest.version}：${destination}`);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) await buildMac();
