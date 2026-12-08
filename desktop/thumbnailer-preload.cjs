const { contextBridge, ipcRenderer } = require('electron');
// Only for desktop/thumbnailer.html: receive one request, answer with JPEG bytes or an error text.
contextBridge.exposeInMainWorld('l2dThumbnailer', {
  onRequest: callback => ipcRenderer.on('l2d:thumb-request', (_event, request) => callback(request)),
  reply: (id, bytes, error) => ipcRenderer.send('l2d:thumb-reply', id, bytes ?? null, error ?? null)
});
