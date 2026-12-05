// What the game can ask of the desktop app (plan D2). The web build checks for `window.ciDesktop`
// and does things the browser way when it is missing.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ciDesktop', {
  platform: process.platform,
  quit: () => ipcRenderer.send('ci:quit'),
  setFullScreen: (on) => ipcRenderer.send('ci:fullscreen', !!on),
  // Co-op on your own network (plan D5): the app runs the game server itself.
  hostLan: () => ipcRenderer.invoke('ci:hostLan'),
  stopLan: () => ipcRenderer.send('ci:stopLan'),
});
