const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

let win;
function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1000, minHeight: 680,
    title: 'EXODUS Video Editor',
    backgroundColor: '#090909',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  win.loadFile(path.join(__dirname, '..', 'src', 'index.html'));
}
app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

ipcMain.handle('pick-media', async () => {
  const result = await dialog.showOpenDialog(win, {
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Video and audio', extensions: ['mp4','mov','mkv','avi','webm','m4v','mpeg','mpg','wmv','flv','vob','vod','mp3','wav','aac','m4a','ogg','flac'] },
      { name: 'All files', extensions: ['*'] }
    ]
  });
  if (result.canceled) return [];
  return result.filePaths.map(p => ({ path: p, name: path.basename(p), url: 'file://' + p.replace(/\\/g, '/') }));
});

ipcMain.handle('export-mp4', async (_event, payload) => {
  const { output, clips = [], audioClips = [], fps = 30, resolution = '1920x1080', quality = 18 } = payload;
  const presets = { '1920x1080':[1920,1080], '1080x1920':[1080,1920], '1080x1350':[1080,1350], '1080x1080':[1080,1080] };
  const [width,height] = presets[resolution] || presets['1920x1080'];
  const safeFps = Number(fps) === 60 ? 60 : 30;
  const crf = [16,18,20].includes(Number(quality)) ? Number(quality) : 18;
  const ffmpeg = path.join(process.resourcesPath || app.getAppPath(), 'bin', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
  if (!fs.existsSync(ffmpeg)) throw new Error('FFmpeg was not found. Add ffmpeg.exe to the app bin folder (see README).');
  if (!clips.length) throw new Error('Add at least one video clip to the timeline.');
  const allInputs = [...clips, ...audioClips];
  const outputDuration = clips.reduce((sum, clip) => sum + Math.max(.05, Number(clip.duration) || 0), 0);
  const args = [];
  allInputs.forEach(c => args.push('-i', c.path));
  const filters = [];
  clips.forEach((c, i) => {
    const sourceIn = Math.max(0, Number(c.sourceIn) || 0);
    const duration = Math.max(.05, Number(c.duration) || 0);
    filters.push(`[${i}:v:0]trim=start=${sourceIn}:duration=${duration},setpts=PTS-STARTPTS,scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=${safeFps},format=yuv420p[v${i}]`);
  });
  filters.push(clips.map((_,i)=>`[v${i}]`).join('')+`concat=n=${clips.length}:v=1:a=0[outv]`);
  if (audioClips.length) {
    audioClips.forEach((c,j)=>{
      const inputIndex=clips.length+j;
      const delay=Math.max(0,Math.round((Number(c.start)||0)*1000));
      filters.push(`[${inputIndex}:a:0]atrim=start=${Math.max(0,Number(c.sourceIn)||0)}:duration=${Math.max(.05,Number(c.duration)||0)},asetpts=PTS-STARTPTS,aresample=48000,adelay=${delay}:all=1[a${j}]`);
    });
    filters.push(audioClips.map((_,j)=>`[a${j}]`).join('')+`amix=inputs=${audioClips.length}:duration=longest:dropout_transition=0:normalize=0,alimiter=limit=0.95[aout]`);
  }
  args.push('-filter_complex_threads','1','-filter_complex', filters.join(';'), '-map', '[outv]');
  if (audioClips.length) args.push('-map','[aout]','-c:a','aac','-b:a','320k','-ar','48000');
  args.push('-t',String(outputDuration),'-c:v','libx264','-preset','medium','-profile:v','high','-crf',String(crf),'-pix_fmt','yuv420p','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-movflags','+faststart','-y',output);
  return await new Promise((resolve,reject)=>{
    const proc=spawn(ffmpeg,args);let stderr='';
    proc.stderr.on('data',d=>{
      stderr=(stderr+d.toString()).slice(-12000);
      const match=stderr.match(/time=\\s*([0-9:.]+)/g);
      if(match&&win)win.webContents.send('export-progress',match[match.length-1].replace('time=','').trim());
    });
    proc.on('error',reject);
    proc.on('close',code=>code===0?resolve({output}):reject(new Error(stderr.slice(-1800)||`FFmpeg exited with code ${code}`)));
  });
});
ipcMain.handle('save-export-path',async()=>{
  const result=await dialog.showSaveDialog(win,{defaultPath:'EXODUS-Export.mp4',filters:[{name:'MP4 Video',extensions:['mp4']}]});
  return result.canceled?null:result.filePath;
});