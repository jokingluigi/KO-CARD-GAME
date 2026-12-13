// 게임 화면에서 "지금 PC 프로그램 안에서 돌고 있다"는 것과 몇 가지 창 기능만 알려 준다(파일·시스템 접근 없음).
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('koDesktop', {
  isApp: true,
  platform: process.platform,
  toggleFullscreen: () => ipcRenderer.invoke('ko:toggle-fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('ko:is-fullscreen'),
  retry: (url) => ipcRenderer.invoke('ko:retry', url),
  quit: () => ipcRenderer.invoke('ko:quit'),
});
