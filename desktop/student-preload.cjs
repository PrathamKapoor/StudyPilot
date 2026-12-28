'use strict';
const { contextBridge, ipcRenderer } = require('electron');
if (globalThis.location?.href.split('#')[0] === 'studypilot://app/desktop/student.html') contextBridge.exposeInMainWorld('study', {
  action: (name, data) => ipcRenderer.invoke('studypilot:student', name, data),
  ask: input => ipcRenderer.invoke('studypilot:student-chat', input),
  stop: () => ipcRenderer.invoke('studypilot:student-stop'),
  onChunk: fn => { ipcRenderer.on('studypilot:student-chunk', (_event, chunk) => fn(chunk)); },
  onAmbientMotion: fn => { ipcRenderer.on('studypilot:ambient-motion', (_event, active) => fn(active === true)); },
  gateway: (envelope, options) => ipcRenderer.invoke('studypilot:gateway-request', envelope, options),
  stopGateway: () => ipcRenderer.invoke('studypilot:gateway-stop'),
  onGatewayEvent: fn => {
    const listener = (_event, data) => fn(data);
    ipcRenderer.on('studypilot:gateway-event', listener);
    return () => ipcRenderer.removeListener('studypilot:gateway-event', listener);
  },
});
