import { app, BrowserWindow } from 'electron';
import { startServer } from './src/server.js';

let expressServer = null;
let mainWindow = null;
let isQuitting = false;

/**
 * Gracefully closes the embedded Express server before quitting Electron.
 */
function shutdownServerAndQuit() {
  if (isQuitting) return;
  isQuitting = true;

  if (expressServer) {
    const srv = expressServer;
    expressServer = null;

    srv.close(() => {
      app.quit();
    });

    if (typeof srv.closeAllConnections === 'function') {
      srv.closeAllConnections();
    }
  } else {
    app.quit();
  }
}

app.whenReady().then(async () => {
  try {
    // Configure writable user data directory before starting the Express server
    process.env.USER_DATA_PATH = app.getPath('userData');

    const { server, port } = await startServer(0);
    expressServer = server;

    mainWindow = new BrowserWindow({
      width: 1280,
      height: 800,
      autoHideMenuBar: true,
      title: 'SmartSchedule',
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false
      }
    });

    mainWindow.on('closed', () => {
      mainWindow = null;
    });

    await mainWindow.loadURL(`http://127.0.0.1:${port}`);
  } catch (err) {
    console.error('Failed to launch SmartSchedule desktop window:', err);
    shutdownServerAndQuit();
  }
});

app.on('window-all-closed', () => {
  shutdownServerAndQuit();
});

app.on('before-quit', () => {
  if (expressServer) {
    const srv = expressServer;
    expressServer = null;
    srv.close();
    if (typeof srv.closeAllConnections === 'function') {
      srv.closeAllConnections();
    }
  }
});
