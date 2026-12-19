/**
 * ColdBend Pro v2.6.0 — Electron Main Process
 * Tarayıcıda çalışan mevcut web uygulamasını (index.html + app.js)
 * macOS (.dmg) ve Windows (.exe) masaüstü uygulaması olarak paketler.
 * Mevcut hesap motoruna dokunmaz; sadece BrowserWindow kabuğudur.
 */
const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

// Tek doğruluk kaynağı: package.json (arayüz rozetiyle aynı olmalı)
const APP_VERSION = require('../package.json').version;
const isMac = process.platform === 'darwin';

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: `ColdBend Pro v${APP_VERSION}`,
    backgroundColor: '#0b0f19',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    },
    autoHideMenuBar: false,
    show: false
  });

  // Yerel web uygulaması — sunucu gerektirmez, file:// ile çalışır.
  const indexPath = path.join(__dirname, '..', 'index.html');
  const allowedIndexUrl = pathToFileURL(indexPath).href;
  mainWindow.loadFile(indexPath);

  mainWindow.once('ready-to-show', () => {
    if (mainWindow) mainWindow.show();
  });

  // Dış bağlantıları (CDN fallback, doküman) varsayılan tarayıcıda aç.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  // Pencere içi beklenmedik yönlendirmeleri (sürükle-bırak dahil) engelle
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (targetUrl === allowedIndexUrl || targetUrl.startsWith(`${allowedIndexUrl}#`)) return;
    event.preventDefault();
    if (targetUrl.startsWith('http://') || targetUrl.startsWith('https://')) {
      shell.openExternal(targetUrl);
    }
  });

  // Yalnızca metin girişlerinde veya seçim varken sağ-tık pano menüsü aç (3D canvas sağ-tık sürüklemeyi bozmaz)
  mainWindow.webContents.on('context-menu', (_event, params) => {
    const items = [];
    if (params.isEditable) {
      const flags = params.editFlags || {};
      items.push(
        { label: 'Geri Al', role: 'undo', enabled: flags.canUndo !== false },
        { label: 'Yinele', role: 'redo', enabled: flags.canRedo !== false },
        { type: 'separator' },
        { label: 'Kes', role: 'cut', enabled: flags.canCut !== false },
        { label: 'Kopyala', role: 'copy', enabled: flags.canCopy !== false },
        { label: 'Yapıştır', role: 'paste', enabled: flags.canPaste !== false },
        { type: 'separator' },
        { label: 'Tümünü Seç', role: 'selectAll', enabled: flags.canSelectAll !== false }
      );
    } else if (params.selectionText && params.selectionText.trim().length > 0) {
      items.push(
        { label: 'Kopyala', role: 'copy' },
        { label: 'Tümünü Seç', role: 'selectAll' }
      );
    }
    if (items.length > 0 && mainWindow && !mainWindow.isDestroyed()) {
      Menu.buildFromTemplate(items).popup({ window: mainWindow });
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Uygulama menüsü (TR) — Yazdır / PDF (imalat kartı) kısayollarını korur.
function buildMenu() {
  const template = [
    ...(isMac
      ? [
          {
            label: 'ColdBend Pro',
            submenu: [
              { label: `ColdBend Pro v${APP_VERSION} Hakkında`, role: 'about' },
              { type: 'separator' },
              { label: 'Çıkış', role: 'quit' }
            ]
          }
        ]
      : []),
    {
      label: 'Dosya',
      submenu: [
        {
          label: 'İmalat Kartı Yazdır / PDF',
          accelerator: 'CmdOrCtrl+P',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('coldbend:trigger-print');
            }
          }
        },
        { type: 'separator' },
        isMac ? { label: 'Kapat', role: 'close' } : { label: 'Çıkış', role: 'quit' }
      ]
    },
    {
      label: 'Düzen',
      submenu: [
        { label: 'Geri Al', role: 'undo' },
        { label: 'Yinele', role: 'redo' },
        { type: 'separator' },
        { label: 'Kes', role: 'cut' },
        { label: 'Kopyala', role: 'copy' },
        { label: 'Yapıştır', role: 'paste' },
        { label: 'Tümünü Seç', role: 'selectAll' }
      ]
    },
    {
      label: 'Görünüm',
      submenu: [
        { label: 'Yeniden Yükle', role: 'reload' },
        { label: 'Yakınlaştır', role: 'zoomIn' },
        { label: 'Uzaklaştır', role: 'zoomOut' },
        { label: 'Gerçek Boyut', role: 'resetZoom' },
        { type: 'separator' },
        { label: 'Tam Ekran', role: 'togglefullscreen' }
      ]
    },
    {
      label: 'Yardım',
      submenu: [
        {
          label: `Release Notları (v${APP_VERSION})`,
          click: async () => {
            await shell.openExternal(
              `https://github.com/SLedgehammer-dev12/Cold-Bending/releases/tag/v${APP_VERSION}`
            );
          }
        }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  buildMenu();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (!isMac) app.quit();
});

// Chromium güvenlik uyarılarını saha kullanımında sessiz geçme.
process.env['ELECTRON_DISABLE_SECURITY_WARNINGS'] = 'true';
