const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  acao: async (nome, ...args) => {
    const r = await ipcRenderer.invoke('acao', nome, ...args);
    if (r.erro) throw new Error(r.erro);
    return r.valor;
  },
  aoMudar: (fn) => ipcRenderer.on('mudou', () => fn()),
});
