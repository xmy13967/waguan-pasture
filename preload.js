const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = (_event, value) => callback(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('desktop', {
  loadState: () => ipcRenderer.invoke('state:load'),
  saveState: state => ipcRenderer.sendSync('state:save', state),
  getMuted: () => ipcRenderer.invoke('app:get-muted'),
  getWindowLayout: () => ipcRenderer.invoke('window:get-layout'),
  setWindowLayout: patch => ipcRenderer.invoke('window:set-layout', patch),
  onWindowLayoutChanged: callback => subscribe('window:layout-changed', callback),
  setMuted: value => ipcRenderer.send('app:muted', value),
  setIgnoreMouse: value => ipcRenderer.send('window:ignore', value),
  dragStart: () => ipcRenderer.send('window:drag-start'),
  dragEnd: () => ipcRenderer.send('window:drag-end'),
  hidePasture: () => ipcRenderer.send('window:hide'),
  openMenu: () => ipcRenderer.send('window:menu'),
  quit: () => ipcRenderer.send('window:quit'),
  onMutedChanged: callback => subscribe('app:muted-changed', callback),
  onShown: callback => subscribe('app:shown', callback)
});
