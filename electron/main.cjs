const { app, BrowserWindow, globalShortcut, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;
let downloadDir = null;
let currentShortcut = 'CommandOrControl+Alt+T'; // 默认快捷键

// 配置文件路径
const configPath = path.join(app.getPath('userData'), 'config.json');

// 加载配置
function loadConfig() {
  try {
    if (fs.existsSync(configPath)) {
      const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      downloadDir = config.downloadDir || null;
      currentShortcut = config.shortcut || 'CommandOrControl+Alt+T';
    }
  } catch (e) {
    console.error('Failed to load config:', e);
  }
}

// 保存配置
function saveConfig() {
  try {
    fs.writeFileSync(configPath, JSON.stringify({ downloadDir, shortcut: currentShortcut }));
  } catch (e) {
    console.error('Failed to save config:', e);
  }
}

// 注册全局快捷键
function registerShortcut() {
  // 先注销所有快捷键
  globalShortcut.unregisterAll();

  const ret = globalShortcut.register(currentShortcut, () => {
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
    console.log('Shortcut registration failed for:', currentShortcut);
    return false;
  }

  console.log('Shortcut registered:', currentShortcut);
  return true;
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

  // 注册快捷键
  registerShortcut();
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

// 获取当前快捷键
ipcMain.handle('get-shortcut', () => {
  return currentShortcut;
});

// 设置快捷键
ipcMain.handle('set-shortcut', (event, newShortcut) => {
  if (!newShortcut) {
    return { success: false, error: 'Invalid shortcut' };
  }

  // 先尝试注册新快捷键
  const oldShortcut = currentShortcut;
  globalShortcut.unregisterAll();

  const ret = globalShortcut.register(newShortcut, () => {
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
    // 注册失败，恢复旧快捷键
    globalShortcut.register(oldShortcut, () => {
      if (mainWindow) {
        if (mainWindow.isFocused()) {
          mainWindow.hide();
        } else {
          mainWindow.show();
          mainWindow.focus();
        }
      }
    });
    return { success: false, error: 'Failed to register shortcut. It may be in use by another application.' };
  }

  currentShortcut = newShortcut;
  saveConfig();
  return { success: true, shortcut: currentShortcut };
});

// 验证快捷键格式
ipcMain.handle('validate-shortcut', (event, shortcut) => {
  // 基本格式验证
  const validModifiers = ['CommandOrControl', 'Ctrl', 'Alt', 'Shift', 'Super', 'Meta'];
  const parts = shortcut.split('+');

  if (parts.length < 2) {
    return { valid: false, error: 'Shortcut must have at least one modifier and one key' };
  }

  const key = parts[parts.length - 1];
  const modifiers = parts.slice(0, -1);

  const hasValidModifier = modifiers.some(m => validModifiers.includes(m));
  if (!hasValidModifier) {
    return { valid: false, error: 'Shortcut must include Ctrl, Alt, Shift, or Command' };
  }

  return { valid: true };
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
