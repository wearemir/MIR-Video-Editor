const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

let win;
function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 680,
    backgroundColor: '#101010',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.loadFile(path.join(__dirname, '..', 'src', 'index.html'));
}
app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

ipcMain.handle('pick-media', async () => {
  const result = await dialog.showOpenDialog(win, {
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Video and audio', extensions: ['mp4','mov','mkv','avi','webm','m4v','mpeg','mpg','wmv','flv','vob','vod','mp3','wav','aac','m4a','ogg','flac'] },
      { name: 'All files', extensions: ['*'] }
    ]
  });
  if (result.canceled) return [];
  return result.filePaths.map(p => ({
    path: p,
    name: path.basename(p),
    url: 'file://' + p.replace(/\\/g, '/')
  }));
});

ipcMain.handle('export-mp4', async (_event, payload) => {
  const { output, clips, fps } = payload;
  const ffmpeg = path.join(process.resourcesPath || app.getAppPath(), 'bin', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
  if (!fs.existsSync(ffmpeg)) {
    throw new Error('FFmpeg was not found. Add ffmpeg.exe to the app bin folder (see README).');
  }
  if (!clips || !clips.length) throw new Error('Add at least one video clip to the timeline.');

  const args = [];
  clips.forEach(c => args.push('-i', c.path));
  const videoLabels = clips.map((_, i) =>
    `[${i}:v:0]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=${fps},format=yuv420p[v${i}]`
  );
  const filter = videoLabels.join(';') + ';' +
    clips.map((_, i) => `[v${i}]`).join('') +
    `concat=n=${clips.length}:v=1:a=0[outv]`;

  args.push(
    '-filter_complex', filter,
    '-map', '[outv]',
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-crf', '20',
    '-movflags', '+faststart',
    '-y', output
  );

  return await new Promise((resolve, reject) => {
    const proc = spawn(ffmpeg, args);
    let stderr = '';
    proc.stderr.on('data', d => {
      stderr += d.toString();
      const matches = stderr.match(/time=\\s*([0-9:.]+)/g);
      if (matches && win) {
        win.webContents.send('export-progress', matches[matches.length - 1].replace('time=', '').trim());
      }
    });
    proc.on('error', reject);
    proc.on('close', code => code === 0
      ? resolve({ output })
      : reject(new Error(stderr.slice(-1800) || `FFmpeg exited with code ${code}`))
    );
  });
});

ipcMain.handle('save-export-path', async () => {
  const result = await dialog.showSaveDialog(win, {
    defaultPath: 'MIR-Export.mp4',
    filters: [{ name: 'MP4 Video', extensions: ['mp4'] }]
  });
  return result.canceled ? null : result.filePath;
});