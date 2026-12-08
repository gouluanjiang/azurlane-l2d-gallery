'use strict';
// Runs off every main thread: fetch the local artwork, decode it already scaled to the
// requested width (height keeps the aspect ratio), and encode it as JPEG.
self.onmessage = async ({ data: { id, url, width } }) => {
  try {
    if (!/^l2d:\/\/gallery\/assets\/skins\/[^/]+$/.test(url) || !Number.isInteger(width) || width < 16 || width > 2048)
      throw new Error('无效请求');
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const bitmap = await createImageBitmap(await response.blob(), { resizeWidth: width, resizeQuality: 'high' });
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d');
    context.fillStyle = '#000';
    context.fillRect(0, 0, bitmap.width, bitmap.height);
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const bytes = await (await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.86 })).arrayBuffer();
    self.postMessage({ id, bytes }, [bytes]);
  } catch (error) {
    self.postMessage({ id, error: String(error?.message || error) });
  }
};
