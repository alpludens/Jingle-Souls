const { app, BrowserWindow, Menu, ipcMain, protocol, session } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const APP_SCHEME = 'app';
const APP_HOST = 'jingle-souls';
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const DEV_URL = process.env.ELECTRON_DEV_URL || '';
const OPEN_DEVTOOLS = process.argv.includes('--devtools');
const START_FULLSCREEN =
  process.argv.includes('--fullscreen') ||
  process.env.ELECTRON_FULLSCREEN === '1' ||
  process.env.ELECTRON_FULLSCREEN === 'true';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.webm': 'audio/webm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.txt': 'text/plain; charset=utf-8'
};

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  }
]);

let mainWindow = null;

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
}

function registerAppProtocol() {
  protocol.handle(APP_SCHEME, async (request) => {
    try {
      const reqUrl = new URL(request.url);
      let reqPath = reqUrl.pathname || '/';
      try {
        reqPath = decodeURIComponent(reqPath);
      } catch {
        return new Response('Bad Request', { status: 400 });
      }

      if (reqPath.startsWith('/__toolbox/')) {
        return new Response(
          JSON.stringify({ ok: false, error: 'Source persistence is only available in dev server mode.' }),
          { status: 501, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
        );
      }

      if (reqPath === '/' || reqPath === '') {
        reqPath = '/index.html';
      }

      const relPath = reqPath.replace(/^\/+/, '');
      let filePath = path.resolve(DIST_DIR, relPath);

      if (filePath !== DIST_DIR && !filePath.startsWith(DIST_DIR + path.sep)) {
        return new Response('Forbidden', { status: 403 });
      }

      try {
        const stat = await fs.promises.stat(filePath);
        if (stat.isDirectory()) {
          filePath = path.join(filePath, 'index.html');
        }
      } catch {
        if (!path.extname(filePath)) {
          filePath = path.join(DIST_DIR, 'index.html');
        } else {
          return new Response('Not Found', { status: 404 });
        }
      }

      const data = await fs.promises.readFile(filePath);
      return new Response(data, {
        status: 200,
        headers: {
          'Content-Type': getMimeType(filePath),
          'Cache-Control': 'no-cache'
        }
      });
    } catch (err) {
      return new Response(`Internal Error: ${String(err?.message || err)}`, { status: 500 });
    }
  });
}

function setupPermissions() {
  const allowed = new Set(['pointerLock', 'fullscreen']);

  session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
    return allowed.has(permission);
  });

  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(allowed.has(permission));
  });
}

function setupIpcHandlers() {
  ipcMain.handle('jingle:request-pointer-lock', async (event) => {
    if (
      !mainWindow ||
      mainWindow.isDestroyed() ||
      event.sender !== mainWindow.webContents ||
      event.sender.isDestroyed()
    ) {
      return { ok: false, name: 'InvalidSenderError', message: 'Window unavailable' };
    }

    if (!mainWindow.isFocused()) {
      return { ok: false, name: 'NotFocusedError', message: 'Window is not focused' };
    }

    const preferUnadjusted = process.platform === 'win32';
    try {
      return await event.sender.executeJavaScript(
        `(() => {
          const canvas = document.getElementById('game-canvas');
          if (!canvas || typeof canvas.requestPointerLock !== 'function') {
            return { ok: false, name: 'NotFoundError', message: 'Canvas unavailable' };
          }
          if (document.pointerLockElement === canvas) {
            return { ok: true, alreadyLocked: true };
          }
          const tryLock = (useUnadjusted) => {
            try {
              const res = useUnadjusted
                ? canvas.requestPointerLock({ unadjustedMovement: true })
                : canvas.requestPointerLock();
              if (res && typeof res.then === 'function') {
                return res.then(
                  () => ({ ok: true, unadjusted: useUnadjusted }),
                  (err) => {
                    const name = err?.name || 'Error';
                    const message = String(err?.message || err);
                    if (
                      useUnadjusted &&
                      (name === 'NotSupportedError' ||
                        name === 'TypeError' ||
                        /unadjusted|not supported|option/i.test(message))
                    ) {
                      return tryLock(false);
                    }
                    return { ok: false, name, message };
                  }
                );
              }
              return { ok: true, unadjusted: useUnadjusted, pending: document.pointerLockElement !== canvas };
            } catch (err) {
              const name = err?.name || 'Error';
              const message = String(err?.message || err);
              if (
                useUnadjusted &&
                (name === 'NotSupportedError' ||
                  name === 'TypeError' ||
                  /unadjusted|not supported|option/i.test(message))
              ) {
                return tryLock(false);
              }
              return { ok: false, name, message };
            }
          };
          return tryLock(${preferUnadjusted ? 'true' : 'false'});
        })()`,
        true
      );
    } catch (err) {
      return {
        ok: false,
        name: err?.name || 'Error',
        message: String(err?.message || err)
      };
    }
  });
}

function setupApplicationMenu() {
  if (process.platform === 'darwin') {
    const viewSubmenu = [{ role: 'togglefullscreen' }];
    if (!app.isPackaged || OPEN_DEVTOOLS) {
      viewSubmenu.unshift({ role: 'reload' }, { role: 'forceReload' }, { role: 'toggleDevTools' }, { type: 'separator' });
    }

    const template = [
      {
        label: app.name,
        submenu: [
          { role: 'about' },
          { type: 'separator' },
          { role: 'hide' },
          { role: 'hideOthers' },
          { role: 'unhide' },
          { type: 'separator' },
          { role: 'quit' }
        ]
      },
      {
        label: 'Edit',
        submenu: [
          { role: 'undo' },
          { role: 'redo' },
          { type: 'separator' },
          { role: 'cut' },
          { role: 'copy' },
          { role: 'paste' },
          { role: 'selectAll' }
        ]
      },
      {
        label: 'View',
        submenu: viewSubmenu
      },
      {
        label: 'Window',
        submenu: [{ role: 'minimize' }, { role: 'close' }]
      }
    ];

    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  } else {
    Menu.setApplicationMenu(null);
  }
}

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 960,
    minHeight: 540,
    title: 'Jingle Souls',
    backgroundColor: '#0a110e',
    show: false,
    fullscreenable: true,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      devTools: !app.isPackaged || OPEN_DEVTOOLS
    }
  });

  if (process.platform !== 'darwin') {
    win.setMenuBarVisibility(false);
  }

  win.on('page-title-updated', (event) => {
    event.preventDefault();
  });

  win.once('ready-to-show', () => {
    if (process.platform === 'darwin') {
      app.focus({ steal: true });
    }
    if (START_FULLSCREEN) {
      win.show();
      if (!win.isFullScreen()) {
        win.setFullScreen(true);
      }
    } else {
      win.maximize();
      win.show();
    }
    win.focus();
    if (OPEN_DEVTOOLS) {
      win.webContents.openDevTools({ mode: 'detach' });
    }
  });

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;

    if (input.key === 'Escape' && input.isAutoRepeat) {
      event.preventDefault();
      return;
    }

    const isF11 = input.key === 'F11';
    const isAltEnter = input.key === 'Enter' && input.alt && !input.control && !input.meta;
    if (isF11 || isAltEnter) {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
      return;
    }

    if (app.isPackaged && !OPEN_DEVTOOLS) {
      const isReload =
        input.key === 'F5' ||
        ((input.control || input.meta) && input.key.toLowerCase() === 'r');
      if (isReload) {
        event.preventDefault();
      }
    }
  });

  win.on('closed', () => {
    if (mainWindow === win) {
      mainWindow = null;
    }
  });

  if (DEV_URL) {
    win.loadURL(DEV_URL);
  } else {
    win.loadURL(`${APP_SCHEME}://${APP_HOST}/index.html`);
  }

  mainWindow = win;
  return win;
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      if (commandLine.includes('--reload')) {
        mainWindow.webContents.reloadIgnoringCache();
      }
      if (commandLine.includes('--fullscreen') && !mainWindow.isFullScreen()) {
        mainWindow.setFullScreen(true);
      }
      if (process.platform === 'darwin') {
        app.focus({ steal: true });
      }
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    app.setName('Jingle Souls');
    registerAppProtocol();
    setupPermissions();
    setupIpcHandlers();
    setupApplicationMenu();
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
