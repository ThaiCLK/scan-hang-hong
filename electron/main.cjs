const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow, Menu, shell, dialog, ipcMain } = require('electron');

// Configure writable paths BEFORE importing server modules
if (app.isPackaged) {
  process.env.APP_USER_DATA_DIR = app.getPath('userData');
  process.env.APP_SOUND_DIR = path.join(process.resourcesPath, 'sound');
  process.env.APP_IS_PACKAGED = '1';
} else {
  process.env.APP_IS_PACKAGED = '0';
}
process.env.APP_VERSION = app.getVersion();

const DATA_ROOT = app.isPackaged ? app.getPath('userData') : path.join(__dirname, '..');
const LOG_FILE = path.join(DATA_ROOT, 'data', 'app.log');

function log(msg) {
  try {
    fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
    fs.appendFileSync(LOG_FILE, `[${new Date().toISOString()}] ${msg}\n`, 'utf8');
  } catch {
    // ignore
  }
}

let mainWindow = null;
let httpServer = null;
let autoUpdater = null;
let updaterConfigured = false;
let lastUpdateStatus = {
  state: 'idle',
  version: app.getVersion(),
  availableVersion: '',
  percent: 0,
  message: '',
};

app.setAppUserModelId('com.scanhanghong.pos');
log(`Startup pid=${process.pid} packaged=${app.isPackaged} version=${app.getVersion()}`);

function emitUpdateStatus(next) {
  lastUpdateStatus = { ...lastUpdateStatus, ...next };
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater:status', lastUpdateStatus);
  }
}

function setupAutoUpdater() {
  if (!app.isPackaged) {
    updaterConfigured = false;
    return;
  }

  // Check if app-update.yml exists (created automatically by electron-builder when GitHub repo is configured)
  const updateConfigPath = path.join(process.resourcesPath, 'app-update.yml');
  if (!fs.existsSync(updateConfigPath)) {
    log('No app-update.yml found -> auto-updater inactive until GitHub repo is configured');
    updaterConfigured = false;
    return;
  }

  try {
    const { autoUpdater: updater } = require('electron-updater');
    autoUpdater = updater;
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
    updaterConfigured = true;

    autoUpdater.on('checking-for-update', () => {
      emitUpdateStatus({ state: 'checking', message: '' });
    });

    autoUpdater.on('update-available', (info) => {
      log(`Update available: ${info?.version}`);
      emitUpdateStatus({
        state: 'available',
        availableVersion: info?.version || '',
        percent: 0,
        message: '',
      });
    });

    autoUpdater.on('update-not-available', () => {
      emitUpdateStatus({ state: 'up-to-date', availableVersion: '', percent: 0 });
    });

    autoUpdater.on('download-progress', (progress) => {
      emitUpdateStatus({
        state: 'downloading',
        percent: Math.round(progress?.percent || 0),
      });
    });

    autoUpdater.on('update-downloaded', (info) => {
      log(`Update downloaded: ${info?.version}`);
      emitUpdateStatus({
        state: 'downloaded',
        availableVersion: info?.version || lastUpdateStatus.availableVersion,
        percent: 100,
      });
    });

    autoUpdater.on('error', (err) => {
      log(`Updater error: ${err?.message || err}`);
      emitUpdateStatus({
        state: 'error',
        message: err?.message || 'Update check failed',
      });
    });

    // Check automatically 4 seconds after launch & every 4 hours
    setTimeout(() => {
      autoUpdater.checkForUpdates().catch(() => {});
    }, 4000);
    setInterval(() => {
      autoUpdater.checkForUpdates().catch(() => {});
    }, 4 * 60 * 60 * 1000);
  } catch (err) {
    log(`Failed to init autoUpdater: ${err?.message || err}`);
    updaterConfigured = false;
  }
}

ipcMain.handle('updater:get-info', () => ({
  version: app.getVersion(),
  isPackaged: app.isPackaged,
  updaterConfigured,
  status: lastUpdateStatus,
}));

ipcMain.handle('updater:check', async () => {
  if (!app.isPackaged) {
    return { ok: false, reason: 'dev_mode' };
  }
  if (!updaterConfigured || !autoUpdater) {
    return { ok: false, reason: 'not_configured' };
  }
  try {
    await autoUpdater.checkForUpdates();
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: 'error', message: err?.message || String(err) };
  }
});

ipcMain.handle('updater:download', async () => {
  if (!updaterConfigured || !autoUpdater) return { ok: false };
  try {
    emitUpdateStatus({ state: 'downloading', percent: 0 });
    await autoUpdater.downloadUpdate();
    return { ok: true };
  } catch (err) {
    emitUpdateStatus({ state: 'error', message: err?.message || String(err) });
    return { ok: false };
  }
});

ipcMain.handle('updater:install', () => {
  if (!updaterConfigured || !autoUpdater) return;
  if (httpServer) {
    try {
      httpServer.closeAllConnections?.();
      httpServer.close();
    } catch {
      // ignore
    }
  }
  autoUpdater.quitAndInstall(false, true);
});

async function bootServer() {
  const serverPath = path.join(__dirname, '..', 'server', 'index.js');
  const mod = await import(pathToFileURL(serverPath).href);
  const { server, port } = await mod.startServer(3000);
  httpServer = server;
  log(`Embedded server listening on http://127.0.0.1:${port}`);
  return port;
}

function createWindow(port) {
  const iconPath = path.join(__dirname, '..', 'assets', 'app-icon.ico');

  mainWindow = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    center: true,
    title: 'Scan Hàng Hỏng — ANS & HAL · Pancake POS',
    icon: iconPath,
    backgroundColor: '#f5f4ef',
    autoHideMenuBar: true,
    show: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  Menu.setApplicationMenu(null);

  mainWindow.webContents.on('did-finish-load', () => {
    log('did-finish-load OK');
  });

  mainWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
    log(`did-fail-load code=${code} desc=${desc} url=${url}`);
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.loadURL(`http://127.0.0.1:${port}`);
  mainWindow.show();
  mainWindow.focus();

  mainWindow.on('closed', () => {
    log('mainWindow closed');
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  try {
    const port = await bootServer();
    createWindow(port);
    setupAutoUpdater();
  } catch (err) {
    log(`Boot error: ${err?.stack || err}`);
    dialog.showErrorBox('Lỗi khởi động Scan Hàng Hỏng', String(err?.message || err));
    app.exit(1);
  }
});

app.on('window-all-closed', () => {
  log('window-all-closed -> shutting down');
  if (httpServer) {
    try {
      httpServer.closeAllConnections?.();
      httpServer.close();
    } catch {
      // ignore
    }
  }
  app.exit(0);
});
