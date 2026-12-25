'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('study', {
  action: (name, data) => ipcRenderer.invoke('studypilot:student', name, data),
  ask: input => ipcRenderer.invoke('studypilot:student-chat', input),
  stop: () => ipcRenderer.invoke('studypilot:student-stop'),
  onChunk: fn => { ipcRenderer.on('studypilot:student-chunk', (_event, chunk) => fn(chunk)); },
});
