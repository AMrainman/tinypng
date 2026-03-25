const { app, BrowserWindow, globalShortcut, ipcMain, dialog, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

let mainWindow;
let downloadDir = null;

// 配置文件路径
const configPath = path.join(app.getPath('userData'), 'config.json');

// 加载配置
function loadConfig() {
  try {
    if (fs.existsSync(configPath)) {
      const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      downloadDir = config.downloadDir || null;
    }
  } catch (e) {
    console.error('Failed to load config:', e);
  }
}

// 保存配置
function saveConfig() {
  try {
    fs.writeFileSync(configPath, JSON.stringify({ downloadDir }));
  } catch (e) {
    console.error('Failed to save config:', e);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 800,
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  // In dev mode, we connect to the Vite server
  const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:3000';

  // Check if we are running in packaged mode or dev mode
  if (app.isPackaged) {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  } else {
    mainWindow.loadURL(devUrl);
  }

  // Register the global shortcut (Ctrl+Alt+T to toggle window)
  const shortcut = 'CommandOrControl+Alt+T';
  const ret = globalShortcut.register(shortcut, () => {
    if (mainWindow) {
      if (mainWindow.isFocused()) {
        mainWindow.hide();
      } else {
        mainWindow.show();
        mainWindow.focus();
      }
    }
  });

  if (!ret) {
    console.log('Shortcut registration failed');
  }
}

// 处理保存文件请求
ipcMain.handle('save-file', async (event, { name, buffer }) => {
  // 如果没有下载目录，让用户选择
  if (!downloadDir) {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '选择保存目录',
      defaultPath: app.getPath('downloads'),
      properties: ['openDirectory', 'createDirectory']
    });

    if (result.canceled || result.filePaths.length === 0) {
      return { success: false, canceled: true };
    }

    downloadDir = result.filePaths[0];
    saveConfig();
  }

  // 确保目录存在
  if (!fs.existsSync(downloadDir)) {
    fs.mkdirSync(downloadDir, { recursive: true });
  }

  // 生成唯一文件名
  let filePath = path.join(downloadDir, name);
  let counter = 1;
  const ext = path.extname(name);
  const baseName = path.basename(name, ext);

  while (fs.existsSync(filePath)) {
    filePath = path.join(downloadDir, `${baseName}_${counter}${ext}`);
    counter++;
  }

  try {
    fs.writeFileSync(filePath, Buffer.from(buffer));
    return { success: true, path: filePath };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

// 重新选择下载目录
ipcMain.handle('choose-download-dir', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '选择保存目录',
    defaultPath: downloadDir || app.getPath('downloads'),
    properties: ['openDirectory', 'createDirectory']
  });

  if (!result.canceled && result.filePaths.length > 0) {
    downloadDir = result.filePaths[0];
    saveConfig();
    return { success: true, path: downloadDir };
  }

  return { success: false, canceled: true };
});

// 获取当前下载目录
ipcMain.handle('get-download-dir', () => {
  return downloadDir;
});

app.whenReady().then(() => {
  loadConfig();
  createWindow();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});
