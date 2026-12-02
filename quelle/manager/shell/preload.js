'use strict';
// Absichtlich generisch: neue Befehle im App-Paket brauchen keine neue Hülle.
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const listeners = new Map();
ipcRenderer.on('k-event', (_e, channel, data) => {
  for (const cb of listeners.get(channel) || []) { try { cb(data); } catch (err) { console.error(err); } }
});

// Fehlermeldungen ohne Electron-Vorspann ("Error invoking remote method …") weiterreichen
const sauber = (e) => new Error(String((e && e.message) || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));

contextBridge.exposeInMainWorld('k', {
  call: (name, ...args) => ipcRenderer.invoke('k', name, ...args).catch((e) => { throw sauber(e); }),
  on: (channel, cb) => {
    if (!listeners.has(channel)) listeners.set(channel, []);
    listeners.get(channel).push(cb);
  },
  pathForFile: (file) => { try { return webUtils.getPathForFile(file); } catch { return ''; } },
});
