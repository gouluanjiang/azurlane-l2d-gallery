const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('l2dDesktop', {
  isMac: process.platform === 'darwin',
  state: () => ipcRenderer.invoke('l2d:state'),
  start: operation => ipcRenderer.invoke('l2d:start', operation),
  checkProgram: () => ipcRenderer.invoke('l2d:program-check'),
  installProgram: version => ipcRenderer.invoke('l2d:program-install', version),
  cancelProgram: () => ipcRenderer.invoke('l2d:program-cancel'),
  onProgramProgress: callback => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on('l2d:program-progress', listener);
    return () => ipcRenderer.removeListener('l2d:program-progress', listener);
  },
  openFolder: () => ipcRenderer.invoke('l2d:folder'),
  favorites: () => ipcRenderer.invoke('l2d:favorites'),
  setFavorite: (id, on) => ipcRenderer.invoke('l2d:favorite-set', id, on),
  settings: () => ipcRenderer.invoke('l2d:settings'),
  setSettings: patch => ipcRenderer.invoke('l2d:settings-set', patch),
  tryoutCatalog: () => ipcRenderer.invoke('l2d:tryout-catalog'),
  onModelsChanged: callback => {
    const listener = () => callback();
    ipcRenderer.on('l2d:models-changed', listener);
    return () => ipcRenderer.removeListener('l2d:models-changed', listener);
  },
  openSample: id => ipcRenderer.invoke('l2d:sample', id),
  tryoutState: () => ipcRenderer.invoke('l2d:tryout-state'),
  onTryout: callback => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on('l2d:tryout', listener);
    return () => ipcRenderer.removeListener('l2d:tryout', listener);
  },
  onFavorites: callback => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on('l2d:favorites', listener);
    return () => ipcRenderer.removeListener('l2d:favorites', listener);
  },
  onRelease: callback => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on('l2d:release', listener);
    return () => ipcRenderer.removeListener('l2d:release', listener);
  },
  onProgress: callback => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on('l2d:progress', listener);
    return () => ipcRenderer.removeListener('l2d:progress', listener);
  }
});
