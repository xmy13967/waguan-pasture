const { app, BrowserWindow, ipcMain, Menu, nativeImage, screen, Tray } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const layout = require('./window-controls.js');

const TITLE = '瓦罐兔场';
let preferredLayout = layout.preferences(null);
let window;
let tray;
let menu;
let dragTimer;
let ignoringMouse = true;
let saveFile;
let state = null;
let muted = false;
let position = null;

function load() {
  saveFile = path.join(app.getPath('userData'), 'save.json');
  for (const candidate of [saveFile, saveFile + '.tmp']) {
    try {
      const saved = JSON.parse(fs.readFileSync(candidate, 'utf8'));
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) continue;
      state = Object.hasOwn(saved, 'game') ? saved.game : saved;
      muted = saved.muted === true;
      preferredLayout = layout.preferences(saved.windowLayout);
      const point = saved.windowPos;
      if (Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)) position = point;
      return;
    } catch (error) {
      if (error.code !== 'ENOENT') console.error('读取牧场存档失败', error);
    }
  }
}

function save() {
  if (!saveFile) return false;
  try {
    fs.mkdirSync(path.dirname(saveFile), { recursive: true });
    const data = { game: state, muted, windowPos: position, windowLayout: preferredLayout };
    fs.writeFileSync(saveFile + '.tmp', JSON.stringify(data), { encoding: 'utf8', flush: true });
    fs.renameSync(saveFile + '.tmp', saveFile);
    return true;
  } catch (error) {
    console.error('保存牧场进度失败', error);
    return false;
  }
}

function fitToScreen(useLastPosition) {
  const saved = useLastPosition && position;
  const display = saved ? screen.getDisplayNearestPoint({ x: saved[0], y: saved[1] }) : screen.getPrimaryDisplay();
  const area = display.workArea;
  const { width, height } = layout.measure(display, preferredLayout);
  const [x, y] = layout.place(area, width, height,
    saved ? saved[0] : area.x + (area.width - width) / 2,
    saved ? saved[1] : area.y + area.height - height, display.scaleFactor);
  return { x, y, width, height };
}

function currentDisplay() {
  return window ? screen.getDisplayMatching(window.getBounds()) : screen.getPrimaryDisplay();
}

function resizeWithin(display) {
  const next = layout.measure(display, preferredLayout);
  const old = window.getBounds();
  const [x, y] = layout.place(display.workArea, next.width, next.height,
    old.x + (old.width-next.width)/2, old.y + old.height-next.height, display.scaleFactor);
  window.setBounds({ x, y, width: next.width, height: next.height });
  position = window.getPosition();
  window.webContents.send('window:layout-changed', next);
  return next;
}

function stopDragging() {
  if (!dragTimer) return;
  clearInterval(dragTimer);
  dragTimer = undefined;
  if (window && !window.isDestroyed()) resizeWithin(currentDisplay());
  save();
}

function startDragging() {
  if (dragTimer || !window) return;
  const start = screen.getCursorScreenPoint();
  const [x, y] = window.getPosition();
  const offset = { x: start.x - x, y: start.y - y };
  dragTimer = setInterval(() => {
    const cursor = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(cursor);
    const [width, height] = window.getSize();
    const [nextX, nextY] = layout.place(display.workArea, width, height, cursor.x - offset.x, cursor.y - offset.y, display.scaleFactor);
    window.setPosition(nextX, nextY);
  }, 16);
}

function setIgnore(value) {
  if (!window || ignoringMouse === value) return;
  ignoringMouse = value;
  if (value) window.setIgnoreMouseEvents(true, { forward: true });
  else window.setIgnoreMouseEvents(false);
}

function showWindow() {
  if (!window) return;
  if (window.isMinimized()) window.restore();
  window.showInactive();
}

function toggleWindow() {
  if (!window) return;
  if (window.isVisible()) window.hide();
  else showWindow();
}

function setMuted(value) {
  muted = Boolean(value);
  if (window) {
    window.webContents.setAudioMuted(muted);
    window.webContents.send('app:muted-changed', muted);
  }
  save();
  refreshMenu();
}

function refreshMenu() {
  if (!tray) return;
  menu = Menu.buildFromTemplate([
    { label: window?.isVisible() ? '收起牧场' : '显示牧场', click: toggleWindow },
    { label: '静音', type: 'checkbox', checked: muted, click: item => setMuted(item.checked) },
    { label: '移回屏幕底部', click: () => {
      if (!window) return;
      window.setBounds(fitToScreen(false));
      window.webContents.send('window:layout-changed', layout.measure(currentDisplay(), preferredLayout));
      position = window.getPosition();
      save();
      showWindow();
    } },
    { type: 'separator' },
    { label: '保存并退出', click: () => app.quit() }
  ]);
  tray.setContextMenu(menu);
}

function createWindow() {
  window = new BrowserWindow({
    ...fitToScreen(true),
    title: TITLE,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    hasShadow: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false
    }
  });
  window.removeMenu();
  window.setAlwaysOnTop(true, 'floating');
  window.setIgnoreMouseEvents(true, { forward: true });
  ignoringMouse = true;
  window.webContents.setAudioMuted(muted);
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.once('ready-to-show', showWindow);
  window.on('show', () => {
    window.webContents.send('app:shown');
    refreshMenu();
  });
  window.on('hide', () => {
    stopDragging();
    setIgnore(true);
    refreshMenu();
  });
  window.on('blur', stopDragging);
  window.on('close', () => {
    stopDragging();
    position = window.getPosition();
    save();
  });
  window.on('closed', () => { window = null; });
  window.loadFile(path.join(__dirname, 'index.html'));
}

function registerIpc() {
  ipcMain.handle('window:get-layout', () => layout.measure(currentDisplay(), preferredLayout));
  ipcMain.handle('window:set-layout', (_event, patch) => {
    preferredLayout = layout.preferences(patch === null ? null : { ...preferredLayout, ...patch });
    const result = resizeWithin(currentDisplay());
    save();
    return result;
  });
  ipcMain.handle('state:load', () => state);
  ipcMain.on('state:save', (event, next) => {
    if (next && typeof next === 'object' && !Array.isArray(next)) {
      state = next;
      event.returnValue = save();
    } else {
      event.returnValue = false;
    }
  });
  ipcMain.handle('app:get-muted', () => muted);
  ipcMain.on('app:muted', (_event, value) => setMuted(value));
  ipcMain.on('window:ignore', (_event, value) => setIgnore(Boolean(value)));
  ipcMain.on('window:drag-start', startDragging);
  ipcMain.on('window:drag-end', stopDragging);
  ipcMain.on('window:hide', () => window?.hide());
  ipcMain.on('window:menu', () => {
    if (window && menu) menu.popup({ window });
  });
  ipcMain.on('window:quit', () => app.quit());
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', showWindow);
  app.whenReady().then(() => {
    load();
    registerIpc();
    createWindow();
    const image = nativeImage.createFromPath(path.join(__dirname, 'assets', 'tray.png'));
    tray = new Tray(image.isEmpty() ? image : image.resize({ width: 24, height: 24 }));
    tray.setToolTip(TITLE);
    tray.on('click', toggleWindow);
    refreshMenu();
    const reposition = () => {
      if (!window) return;
      resizeWithin(currentDisplay());
    };
    screen.on('display-removed', reposition);
    screen.on('display-metrics-changed', reposition);
  });
  app.on('window-all-closed', () => app.quit());
}
