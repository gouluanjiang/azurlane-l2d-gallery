if (process.platform === 'darwin') {
  const { buildMac } = await import('./build-mac.mjs');
  await buildMac();
} else if (process.platform === 'win32') {
  await import('./build-windows.mjs');
} else {
  throw new Error('请在 macOS 或 Windows 上构建桌面版');
}
