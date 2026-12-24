const { app, BrowserWindow } = require('electron');

app.whenReady().then(() => {
  const window = new BrowserWindow({ width: 1280, height: 800, frame: false });
  window.removeMenu();
  window.loadURL(`http://127.0.0.1:${process.env.GITHOME_DEMO_PORT}/`);
});
