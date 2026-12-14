// KO CARD GAME PC 프로그램 — 브라우저 티(주소창·메뉴·새 창·확대)를 없앤 전용 게임 창.
const { app, BrowserWindow, shell, Menu, ipcMain, screen, nativeTheme } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { GAME_URL, ALLOWED_HOSTS } = require('./config');

app.setName('KO CARD GAME');
app.setAppUserModelId('com.kocardgame.desktop'); // 윈도우 작업 표시줄·알림에서 'KO CARD GAME'으로 묶이게
nativeTheme.themeSource = 'dark'; // 윈도우 창 맨 위 제목 막대를 밝은 회색 대신 어두운 색으로
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); // 켜자마자 타이틀 음악
if (!app.requestSingleInstanceLock()) app.quit(); // 두 번 실행하면 기존 창을 앞으로

const statePath = () => path.join(app.getPath('userData'), 'window-state.json');
const readState = () => { try { return JSON.parse(fs.readFileSync(statePath(), 'utf8')); } catch { return {}; } };
const saveState = (win) => {
  try { fs.writeFileSync(statePath(), JSON.stringify({ bounds: win.getNormalBounds(), maximized: win.isMaximized(), fullScreen: win.isFullScreen() })); } catch { /* 저장 실패는 무시 */ }
};
const isGameUrl = (url) => { try { return ALLOWED_HOSTS.includes(new URL(url).hostname); } catch { return false; } };
// 게임 밖 링크는 웹 주소(http·https)만 PC 브라우저로 연다. 파일·프로그램 실행 주소 같은 건 무시(보안).
const openOutside = (url) => { try { const { protocol } = new URL(url); if (protocol === 'https:' || protocol === 'http:') void shell.openExternal(url); } catch { /* 잘못된 주소 */ } };
// 저장된 창 위치가 지금 연결된 모니터 안에 있는지(모니터를 빼면 창이 화면 밖에서 열리던 문제)
const onScreen = (b) => {
  if (!b || ![b.x, b.y, b.width, b.height].every(Number.isFinite)) return false;
  return screen.getAllDisplays().some(({ workArea: a }) => {
    const w = Math.min(b.x + b.width, a.x + a.width) - Math.max(b.x, a.x);
    const h = Math.min(b.y + b.height, a.y + a.height) - Math.max(b.y, a.y);
    return w >= 200 && h >= 120; // 창 제목 부분이 충분히 보여야 '화면 안'
  });
};

let win = null;
let splash = null;

function createSplash() {
  splash = new BrowserWindow({ width: 520, height: 320, frame: false, resizable: false, show: true, backgroundColor: '#0a0a0a', alwaysOnTop: true, skipTaskbar: true, webPreferences: { sandbox: true } });
  splash.loadFile(path.join(__dirname, 'pages', 'splash.html'));
}

function createWindow() {
  const state = readState();
  const area = screen.getPrimaryDisplay().workAreaSize;
  const saved = onScreen(state.bounds) ? state.bounds : null;
  win = new BrowserWindow({
    width: Math.min(saved?.width ?? 1600, area.width), height: Math.min(saved?.height ?? 900, area.height),
    x: saved?.x, y: saved?.y, center: !saved, minWidth: 960, minHeight: 600,
    show: false, backgroundColor: '#0a0a0a', title: 'KO CARD GAME', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  Menu.setApplicationMenu(null); // 파일·편집 메뉴 없음
  if (state.maximized) win.maximize();
  if (state.fullScreen) win.setFullScreen(true);

  // 게임 서버 밖 링크는 게임 창이 아니라 PC 기본 브라우저로 연다.
  win.webContents.setWindowOpenHandler(({ url }) => {
    // 게임 안 주소를 새 창으로 열려고 하면 같은 창에서 연다(아무 일도 안 일어나던 것 방지)
    if (isGameUrl(url)) win.loadURL(url); else openOutside(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => { if (!isGameUrl(url) && !url.startsWith('file:')) { event.preventDefault(); openOutside(url); } });
  // 창 제목은 늘 'KO CARD GAME' (화면마다 '컬렉션 · KO CARD GAME'처럼 웹페이지 제목이 되던 것)
  win.on('page-title-updated', (event) => event.preventDefault());

  // 단축키: F11 전체 화면, Alt+Enter 전체 화면, F12/개발자 도구 막음, Ctrl+R 새로고침은 허용하지 않음(게임 중 실수 방지)
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const key = input.key.toLowerCase();
    if (key === 'f11' || (input.alt && key === 'enter')) { win.setFullScreen(!win.isFullScreen()); event.preventDefault(); }
    else if (key === 'f12' || (input.control && input.shift && key === 'i')) event.preventDefault();
    else if ((input.control || input.meta) && key === 'r') event.preventDefault();
    else if (key === 'f5') event.preventDefault();
  });
  // 큰 모니터(창이 1920×1080보다 클 때): 게임 화면 전체를 그 비율만큼 키운다(최대 2배).
  // 예) 2560×1440 → 1.33배: 1920×1080에서 보던 화면이 그대로 커진다. 작은 창은 1배 그대로.
  // (사용자가 Ctrl+휠로 바꾸는 확대는 계속 막는다)
  const fitZoom = () => {
    if (!win || win.isDestroyed()) return;
    const [w, h] = win.getContentSize();
    const factor = Math.max(1, Math.min(2, Math.min(w / 1920, h / 1080)));
    win.webContents.setZoomFactor(Math.round(factor * 100) / 100);
  };
  fitZoom();
  win.webContents.on('zoom-changed', fitZoom);
  win.webContents.on('did-finish-load', fitZoom);
  for (const event of ['resize', 'enter-full-screen', 'leave-full-screen', 'maximize', 'unmaximize']) win.on(event, fitZoom);

  // 접속 실패 시 브라우저 오류 화면 대신 게임 안내 화면
  win.webContents.on('did-fail-load', (_event, code, _desc, url, isMainFrame) => {
    if (!isMainFrame || code === -3) return; // -3: 사용자가 이동 취소
    win.loadFile(path.join(__dirname, 'pages', 'offline.html'), { query: { retry: url || GAME_URL } });
  });
  win.once('ready-to-show', () => { splash?.destroy(); splash = null; win.show(); });
  for (const event of ['resize', 'move', 'close']) win.on(event, () => saveState(win));
  win.on('closed', () => { win = null; });
  win.loadURL(GAME_URL);
  // 점검용: KO_SHOT=파일경로 로 실행하면 화면을 찍고 종료
  if (process.env.KO_SHOT) win.webContents.once('did-finish-load', () => setTimeout(async () => {
    const image = await win.webContents.capturePage(); fs.writeFileSync(process.env.KO_SHOT, image.toPNG());
    const probe = await win.webContents.executeJavaScript(`JSON.stringify({desktop: !!window.koDesktop?.isApp, native: document.documentElement.classList.contains('ko-native'), title: document.title, url: location.href})`).catch(e => String(e));
    fs.writeFileSync(process.env.KO_SHOT + '.json', JSON.stringify({ ...JSON.parse(probe), windowTitle: win.getTitle(), bounds: win.getBounds(), zoom: win.webContents.getZoomFactor() })); app.quit();
  }, Number(process.env.KO_SHOT_WAIT || 12000)));
}

ipcMain.handle('ko:toggle-fullscreen', () => { if (win) win.setFullScreen(!win.isFullScreen()); return win?.isFullScreen() ?? false; });
ipcMain.handle('ko:is-fullscreen', () => win?.isFullScreen() ?? false);
ipcMain.handle('ko:retry', (_e, url) => { if (win) win.loadURL(isGameUrl(url) ? url : GAME_URL); });
ipcMain.handle('ko:quit', () => app.quit());

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => { createSplash(); createWindow(); });
app.on('window-all-closed', () => app.quit());
