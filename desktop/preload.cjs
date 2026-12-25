'use strict';
const {contextBridge,ipcRenderer}=require('electron');
const invoke=(name,...args)=>ipcRenderer.invoke('studypilot:'+name,...args);
contextBridge.exposeInMainWorld('pilot',{
 chooseFolder:()=>invoke('choose'),workspaceState:()=>invoke('workspace'),forgetFolder:()=>invoke('forget'),listFiles:()=>invoke('list'),readFile:relative=>invoke('read',relative),searchFiles:query=>invoke('search',query),
 saveNote:note=>invoke('save',note),openFile:relative=>invoke('open',relative),revealFile:relative=>invoke('reveal',relative),
 modelConfig:()=>invoke('config'),learningProgress:()=>invoke('learning-progress'),sessions:()=>invoke('sessions'),saveSession:record=>invoke('session-save',record),clearSessions:()=>invoke('session-clear'),askModel:data=>invoke('agent',data),webSearch:data=>invoke('web',data),allocatePlan:data=>invoke('plan',data),openUrl:url=>invoke('open-url',url),
 catalog:()=>invoke('catalog'),updateCatalog:()=>invoke('catalog-update'),openLearning:()=>invoke('learning')
});
