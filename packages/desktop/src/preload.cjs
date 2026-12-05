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
  // Saves in a file on disk with a backup each launch, and the app's log for bug reports (plan D3).
  readSave: () => ipcRenderer.sendSync('ci:saveRead'),
  writeSave: (text) => ipcRenderer.send('ci:saveWrite', String(text)),
  log: (line) => ipcRenderer.send('ci:log', String(line)),
  logTail: () => ipcRenderer.sendSync('ci:logTail'),
  // Community call files (plan D6).
  listCalls: () => ipcRenderer.invoke('ci:listCalls'),
  openCallsFolder: () => ipcRenderer.send('ci:openCallsFolder'),
});
