const { app, BrowserWindow, Menu, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

// Resolve portable App Root folder (next to portable .exe, installed .exe, or project root)
function getAppRootDir() {
  if (process.env.PORTABLE_EXECUTABLE_DIR) return process.env.PORTABLE_EXECUTABLE_DIR;
  if (app.isPackaged) {
    if (process.platform === 'win32') return path.dirname(app.getPath('exe'));
    return path.join(app.getPath('documents'), 'EchoReport Studio');
  }
  return path.resolve(__dirname, '..');
}

const APP_ROOT = getAppRootDir();
const APP_DATA_DIR = path.join(APP_ROOT, 'AppData');
const DEFAULT_REPORTS_DIR = path.join(APP_ROOT, 'Echo Reports');
const SETTINGS_PATH = path.join(APP_DATA_DIR, 'settings.json');
const TEMPLATES_PATH = path.join(APP_DATA_DIR, 'templates.json');
const ARCHIVE_PATH = path.join(APP_DATA_DIR, 'reports_archive.json');

// Keep ALL Chromium/Electron userData (localStorage, cache, prefs) inside <AppRoot>\AppData
fs.mkdirSync(APP_DATA_DIR, { recursive: true });
fs.mkdirSync(DEFAULT_REPORTS_DIR, { recursive: true });
app.setPath('userData', APP_DATA_DIR);

let mainWin = null;

function readSettings() {
  try {
    if (fs.existsSync(SETTINGS_PATH)) return JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'));
  } catch (e) {}
  return { reportsBaseDir: DEFAULT_REPORTS_DIR };
}

function writeSettings(obj) {
  fs.mkdirSync(APP_DATA_DIR, { recursive: true });
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(obj, null, 2), 'utf8');
}

function getReportsBaseDir() {
  const s = readSettings();
  return (s && s.reportsBaseDir && s.reportsBaseDir.trim()) ? s.reportsBaseDir.trim() : DEFAULT_REPORTS_DIR;
}

function getStorageConfig() {
  const reportsBaseDir = getReportsBaseDir();
  return {
    appRoot: APP_ROOT,
    appDataDir: APP_DATA_DIR,
    reportsBaseDir,
    isCustomReportsDir: path.resolve(reportsBaseDir) !== path.resolve(DEFAULT_REPORTS_DIR)
  };
}

function ensureTargetDir(monthFolder, dateFolder) {
  const base = getReportsBaseDir();
  const dir = path.join(base, monthFolder, dateFolder);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

ipcMain.handle('get-storage-config', () => getStorageConfig());

ipcMain.handle('choose-reports-folder', async () => {
  const res = await dialog.showOpenDialog(mainWin, {
    title: 'Select Echo Reports Folder',
    defaultPath: getReportsBaseDir(),
    properties: ['openDirectory', 'createDirectory']
  });
  if (res.canceled || !res.filePaths || !res.filePaths.length) return { canceled: true };
  let chosen = res.filePaths[0];
  // Ensure an "Echo Reports" folder if the user picked a generic parent folder
  if (path.basename(chosen).toLowerCase() !== 'echo reports') {
    chosen = path.join(chosen, 'Echo Reports');
  }
  fs.mkdirSync(chosen, { recursive: true });
  writeSettings({ reportsBaseDir: chosen });
  return { canceled: false, ...getStorageConfig() };
});

ipcMain.handle('reset-reports-folder', () => {
  fs.mkdirSync(DEFAULT_REPORTS_DIR, { recursive: true });
  writeSettings({ reportsBaseDir: DEFAULT_REPORTS_DIR });
  return getStorageConfig();
});

ipcMain.handle('open-reports-folder', async () => {
  const dir = getReportsBaseDir();
  fs.mkdirSync(dir, { recursive: true });
  await shell.openPath(dir);
  return { ok: true };
});

ipcMain.handle('save-report-file', async (_event, { monthFolder, dateFolder, filename, bytes }) => {
  const dir = ensureTargetDir(monthFolder, dateFolder);
  const fullPath = path.join(dir, filename);
  fs.writeFileSync(fullPath, Buffer.from(bytes));
  return { ok: true, fullPath };
});

ipcMain.handle('generate-pdf-to-folder', async (_event, { monthFolder, dateFolder, filename }) => {
  if (!mainWin) return { ok: false };
  const dir = ensureTargetDir(monthFolder, dateFolder);
  const fullPath = path.join(dir, filename);
  const pdfBuffer = await mainWin.webContents.printToPDF({
    pageSize: 'A4',
    printBackground: true,
    margins: { top: 0.3, bottom: 0.3, left: 0.3, right: 0.3 }
  });
  fs.writeFileSync(fullPath, pdfBuffer);
  return { ok: true, fullPath };
});

ipcMain.handle('sync-app-data', async (_event, { customTemplates, savedReports }) => {
  fs.mkdirSync(APP_DATA_DIR, { recursive: true });
  if (Array.isArray(customTemplates)) fs.writeFileSync(TEMPLATES_PATH, JSON.stringify(customTemplates, null, 2), 'utf8');
  if (Array.isArray(savedReports)) fs.writeFileSync(ARCHIVE_PATH, JSON.stringify(savedReports, null, 2), 'utf8');
  return { ok: true };
});

ipcMain.handle('load-app-data', async () => {
  const out = { customTemplates: [], savedReports: [] };
  try { if (fs.existsSync(TEMPLATES_PATH)) out.customTemplates = JSON.parse(fs.readFileSync(TEMPLATES_PATH, 'utf8')); } catch (e) {}
  try { if (fs.existsSync(ARCHIVE_PATH)) out.savedReports = JSON.parse(fs.readFileSync(ARCHIVE_PATH, 'utf8')); } catch (e) {}
  return out;
});

function createWindow() {
  mainWin = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    icon: path.join(__dirname, process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    title: 'EchoReport Studio — White-Label Public Edition',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  Menu.setApplicationMenu(null);
  // In packaged .exe (app.asar), www/ sits next to main.js; in dev mode it sits in ../www/
  const candidates = [
    path.join(__dirname, 'www', 'index.html'),
    path.join(__dirname, '..', 'www', 'index.html'),
    path.join(process.resourcesPath || '', 'app.asar', 'www', 'index.html'),
    path.join(process.resourcesPath || '', 'www', 'index.html')
  ];
  const indexPath = candidates.find(p => fs.existsSync(p));
  if (indexPath) {
    mainWin.loadFile(indexPath);
  } else {
    mainWin.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(
      '<h2>EchoReport Studio could not find www/index.html</h2><pre>' + candidates.join('\n') + '</pre>'
    ));
  }
  mainWin.webContents.on('did-fail-load', (_e, code, desc) => {
    console.error('Failed to load EchoReport Studio:', code, desc);
  });
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
