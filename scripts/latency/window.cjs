const { app, BrowserWindow } = require('electron');

let window;
app.whenReady().then(() => {
  window = new BrowserWindow({
    width: 1460,
    height: 930,
    useContentSize: true,
    show: false,
    webPreferences: { backgroundThrottling: false },
  });
  window.removeMenu();
  window.loadURL('about:blank#ready');
  window.showInactive();
});
