const { app, BrowserWindow } = require('electron');

let window;
app.whenReady().then(() => {
  window = new BrowserWindow({ width: 1280, height: 900, useContentSize: true });
  window.removeMenu();
  window.loadURL('about:blank');
});
