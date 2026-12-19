const $ = id => document.getElementById(id);
let media = [], clips = [], selected = null, zoom = 1, playheadSeconds = 0;
const video = $('preview');

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.style.display = 'block';
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.style.display = 'none', 3500);
}
function fmt(s) {
  s = Math.max(0, Math.floor(s || 0));
  return [Math.floor(s / 3600), Math.floor(s % 3600 / 60), s % 60]
    .map(n => String(n).padStart(2, '0')).join(':');
}
function isAudio(name) {
  return /\\.(mp3|wav|aac|m4a|ogg|flac)$/i.test(name);
}
function renderMedia() {
  const box = $('mediaList');
  box.innerHTML = '';
  if (!media.length) {
    box.innerHTML = '<div class="empty">Import videos or audio to begin.</div>';
    return;
  }
  media.forEach((m, i) => {
    const el = document.createElement('div');
    el.className = 'media-item';
    el.textContent = (isAudio(m.name) ? '♫  ' : '▣  ') + m.name;
    el.draggable = true;
    el.title = m.path;
    el.addEventListener('dragstart', e => e.dataTransfer.setData('media-index', String(i)));
    el.addEventListener('click', () => {
      document.querySelectorAll('.media-item').forEach(x => x.classList.remove('selected'));
      el.classList.add('selected');
      if (!isAudio(m.name)) {
        video.src = m.url;
        video.classList.add('active');
        $('previewEmpty').style.display = 'none';
      }
    });
    box.appendChild(el);
  });
}
function renderTimeline() {
  ['videoTrack', 'audioTrack'].forEach(id => $(id).innerHTML = '');
  clips.forEach(c => {
    const el = document.createElement('div');
    el.className = 'clip' + (c.audio ? ' audio' : '') + (selected === c.id ? ' selected' : '');
    el.style.left = (c.start * 6 * zoom) + 'px';
    el.style.width = Math.max(36, c.duration * 6 * zoom) + 'px';
    el.textContent = c.name;
    el.title = `${c.name} · ${c.duration.toFixed(1)}s`;
    el.addEventListener('click', () => {
      selected = c.id;
      renderTimeline();
      renderProperties();
    });
    el.draggable = true;
    el.addEventListener('dragstart', e => e.dataTransfer.setData('clip-id', c.id));
    $(c.audio ? 'audioTrack' : 'videoTrack').appendChild(el);
  });
  $('videoTrack').appendChild(Object.assign(document.createElement('span'), {
    className: 'drop-label',
    textContent: clips.some(c => !c.audio) ? '' : 'Drop video clips here'
  }));
  $('audioTrack').appendChild(Object.assign(document.createElement('span'), {
    className: 'drop-label',
    textContent: clips.some(c => c.audio) ? '' : 'Drop audio clips here'
  }));
  $('playhead').style.left = (playheadSeconds * 6 * zoom) + 'px';
  $('ruler').style.backgroundSize = (100 * zoom) + 'px 100%';
}
function renderProperties() {
  const c = clips.find(x => x.id === selected);
  $('propertiesBody').innerHTML = c
    ? `<div style="color:#eee;word-break:break-word">${c.name}</div><p style="color:#888">${c.audio ? 'Audio' : 'Video'} clip</p><p style="color:#aaa">Start: ${c.start.toFixed(2)}s</p><p style="color:#aaa">Duration: ${c.duration.toFixed(2)}s</p>`
    : '<div class="empty">Select a timeline clip to view its details.</div>';
}
async function addMedia() {
  const items = await window.mir.pickMedia();
  for (const m of items) {
    let duration = 10;
    if (!isAudio(m.name)) {
      const probe = document.createElement('video');
      probe.src = m.url;
      await new Promise(resolve => {
        probe.onloadedmetadata = () => {
          duration = Number.isFinite(probe.duration) ? probe.duration : 10;
          resolve();
        };
        probe.onerror = () => resolve();
        setTimeout(resolve, 1200);
      });
    }
    media.push({ ...m, duration });
  }
  renderMedia();
  if (items.length) toast(`${items.length} file(s) imported`);
}
function addToTrack(index, track) {
  const m = media[index];
  if (!m) return;
  const audio = isAudio(m.name);
  if ((track === 'audio') !== audio) {
    toast(audio ? 'Audio files belong on the audio track.' : 'Video files belong on the video track.');
    return;
  }
  const end = clips.filter(c => c.audio === audio)
    .reduce((v, c) => Math.max(v, c.start + c.duration), 0);
  clips.push({
    id: crypto.randomUUID(),
    path: m.path,
    url: m.url,
    name: m.name,
    start: end,
    duration: m.duration,
    audio
  });
  selected = clips[clips.length - 1].id;
  renderTimeline();
  renderProperties();
}
['videoTrack', 'audioTrack'].forEach(id => {
  const el = $(id);
  el.addEventListener('dragover', e => e.preventDefault());
  el.addEventListener('drop', e => {
    e.preventDefault();
    const idx = e.dataTransfer.getData('media-index');
    if (idx !== '') addToTrack(Number(idx), id === 'audioTrack' ? 'audio' : 'video');
  });
});
$('importBtn').onclick = addMedia;
$('splitBtn').onclick = () => {
  const c = clips.find(x => x.id === selected);
  if (!c) { toast('Select a clip first.'); return; }
  const local = playheadSeconds - c.start;
  if (local <= 0 || local >= c.duration) {
    toast('Move the playhead inside the selected clip to split it.');
    return;
  }
  const second = { ...c, id: crypto.randomUUID(), start: playheadSeconds, duration: c.duration - local };
  c.duration = local;
  clips.push(second);
  selected = second.id;
  renderTimeline();
  renderProperties();
};
$('deleteBtn').onclick = () => {
  if (!selected) return;
  clips = clips.filter(c => c.id !== selected);
  selected = null;
  renderTimeline();
  renderProperties();
};
$('zoomIn').onclick = () => { zoom = Math.min(4, zoom * 1.25); renderTimeline(); };
$('zoomOut').onclick = () => { zoom = Math.max(.4, zoom / 1.25); renderTimeline(); };
$('trackArea').addEventListener('click', e => {
  if (e.target.classList.contains('clip')) return;
  const r = $('trackArea').getBoundingClientRect();
  playheadSeconds = Math.max(0, (e.clientX - r.left) / 6 / zoom);
  $('timecode').textContent = fmt(playheadSeconds);
  $('playhead').style.left = (playheadSeconds * 6 * zoom) + 'px';
});
video.addEventListener('timeupdate', () => {
  playheadSeconds = video.currentTime;
  $('timecode').textContent = fmt(playheadSeconds);
  $('playhead').style.left = (playheadSeconds * 6 * zoom) + 'px';
});
$('exportBtn').onclick = async () => {
  const videoClips = clips.filter(c => !c.audio).sort((a, b) => a.start - b.start);
  if (!videoClips.length) { toast('Add video clips to the timeline before exporting.'); return; }
  const output = await window.mir.saveExportPath();
  if (!output) return;
  $('status').textContent = 'Rendering…';
  $('exportBtn').disabled = true;
  try {
    await window.mir.exportMp4({ output, clips: videoClips, fps: Number($('fps').value) });
    toast('Export complete: ' + output);
    $('status').textContent = 'Export complete';
  } catch (e) {
    toast(e.message);
    $('status').textContent = 'Export failed';
  } finally {
    $('exportBtn').disabled = false;
  }
};
window.mir.onExportProgress(v => $('status').textContent = 'Rendering · ' + v);
renderMedia();
renderTimeline();