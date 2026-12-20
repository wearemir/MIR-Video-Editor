const $ = id => document.getElementById(id);
let media = [], clips = [], selected = null, zoom = 1, playheadSeconds = 0;
let pointerEdit = null, playbackTimer = null;
const video = $('preview');
const PX_PER_SECOND = 6;

const SOCIAL_PRESETS = {
  tiktok:{resolution:'1080x1920',fps:30,info:'Full-screen vertical · 1080p · 30 FPS baseline. Use 60 FPS for fast motion.'},
  instagramReels:{resolution:'1080x1920',fps:30,info:'Reels · 9:16 · 1080p · 30 FPS. Keep key text clear of interface overlays.'},
  instagramStories:{resolution:'1080x1920',fps:30,info:'Stories · 9:16 · 1080p · 30 FPS.'},
  youtubeShorts:{resolution:'1080x1920',fps:30,info:'Shorts · 9:16 · 1080p · up to 60 FPS.'},
  facebookReels:{resolution:'1080x1920',fps:30,info:'Reels · 9:16 · 1080p · 30 FPS baseline.'},
  snapchat:{resolution:'1080x1920',fps:30,info:'Spotlight · 9:16 · 1080p · 30 FPS.'},
  pinterest:{resolution:'1080x1920',fps:30,info:'Video Pin · vertical 9:16 · 1080p.'},
  instagramFeed:{resolution:'1080x1350',fps:30,info:'Portrait feed · 4:5 · 1080 × 1350 · 30 FPS.'},
  linkedin:{resolution:'1920x1080',fps:30,info:'Professional feed · 16:9 · 1080p · 30 FPS.'},
  x:{resolution:'1920x1080',fps:30,info:'X video · 16:9 · 1080p · 30 FPS. Account upload limits vary.'},
  youtube:{resolution:'1920x1080',fps:30,info:'YouTube · 16:9 · 1080p · use 30 or 60 FPS to match source.'},
  facebookFeed:{resolution:'1920x1080',fps:30,info:'Facebook feed · 16:9 · 1080p · 30 FPS.'}
};
function applySocialPreset(){
  const key=$('platformPreset').value, p=SOCIAL_PRESETS[key];
  if(p){$('resolution').value=p.resolution;$('fps').value=String(p.fps);$('presetInfo').textContent=p.info+'  ·  H.264 MP4 / AAC 48 kHz';}
  else $('presetInfo').textContent='Choose your own resolution and frame rate. H.264 MP4 / AAC 48 kHz.';
}
$('platformPreset').addEventListener('change',applySocialPreset);
['resolution','fps'].forEach(id=>$(id).addEventListener('change',()=>{$('platformPreset').value='custom';applySocialPreset();}));
applySocialPreset();


function fitTimeline() {
  const area = $('trackArea');
  const end = Math.max(1, ...clips.map(c => c.start + c.duration));
  const usable = Math.max(180, area.clientWidth - 48);
  zoom = Math.max(.12, Math.min(8, usable / (PX_PER_SECOND * end)));
  renderTimeline();
}

async function makeThumbnail(item) {
  if (isAudio(item.name)) return null;
  const probe = document.createElement('video');
  probe.muted = true; probe.preload = 'metadata'; probe.src = item.url;
  try {
    await new Promise((resolve, reject) => {
      probe.onloadedmetadata = resolve; probe.onerror = reject;
      setTimeout(() => reject(new Error('thumbnail timeout')), 5000);
    });
    const seekTo = Math.min(1, Math.max(0, (probe.duration || 1) * .12));
    if (seekTo > 0) await new Promise(resolve => { probe.onseeked = resolve; probe.currentTime = seekTo; setTimeout(resolve, 1500); });
    const canvas = document.createElement('canvas');
    canvas.width = 240; canvas.height = 135;
    canvas.getContext('2d').drawImage(probe, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', .68);
  } catch (_) { return null; }
  finally { probe.removeAttribute('src'); probe.load(); }
}

function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.style.display = 'block';
  clearTimeout(toast.timer); toast.timer = setTimeout(() => t.style.display = 'none', 3500);
}
function fmt(s) {
  s = Math.max(0, Math.floor(s || 0));
  return [Math.floor(s / 3600), Math.floor(s % 3600 / 60), s % 60].map(n => String(n).padStart(2, '0')).join(':');
}
function isAudio(name) { return /\.(mp3|wav|aac|m4a|ogg|flac)$/i.test(name); }
function px(seconds) { return seconds * PX_PER_SECOND * zoom; }
function durationAt(t) { return clips.reduce((m,c) => Math.max(m,c.start+c.duration), 0); }
function activeVideoAt(t) { return clips.filter(c => !c.audio && t >= c.start && t < c.start+c.duration).sort((a,b)=>b.start-a.start)[0]; }
function setPlayhead(t, seekPreview = true) {
  playheadSeconds = Math.max(0, Math.min(t, Math.max(durationAt(t), 0)));
  $('timecode').textContent = fmt(playheadSeconds);
  $('playhead').style.left = px(playheadSeconds) + 'px';
  if (seekPreview) {
    const c = activeVideoAt(playheadSeconds);
    if (c) {
      if (video.dataset.clipId !== c.id) {
        video.src = c.url; video.dataset.clipId = c.id;
        video.classList.add('active'); $('previewEmpty').style.display = 'none';
      }
      const target = Math.max(0, c.sourceIn + playheadSeconds - c.start);
      if (Number.isFinite(target) && Math.abs(video.currentTime-target) > .35) video.currentTime = target;
    } else if (video.dataset.clipId) {
      video.pause(); video.removeAttribute('src'); video.load(); delete video.dataset.clipId;
      video.classList.remove('active'); $('previewEmpty').style.display = 'block';
    }
  }
}
function renderMedia() {
  const box = $('mediaList'); box.innerHTML = '';
  if (!media.length) { box.innerHTML = '<div class="empty">Import videos or audio to begin.</div>'; return; }
  media.forEach((m,i) => {
    const el=document.createElement('div'); el.className='media-item'+(m.thumbnail?' has-thumb':'');
    if (m.thumbnail) { const img=document.createElement('img'); img.src=m.thumbnail; img.alt=''; el.appendChild(img); }
    const name=document.createElement('span'); name.textContent=(isAudio(m.name)?'♫  ':'▣  ')+m.name; el.appendChild(name);
    el.draggable=true; el.title=m.path;
    el.addEventListener('dragstart',e=>e.dataTransfer.setData('media-index',String(i)));
    el.addEventListener('click',()=>{
      document.querySelectorAll('.media-item').forEach(x=>x.classList.remove('selected')); el.classList.add('selected');
      if(!isAudio(m.name)){video.src=m.url;video.dataset.clipId='';video.classList.add('active');$('previewEmpty').style.display='none';}
    });
    box.appendChild(el);
  });
}
function renderTimeline() {
  ['videoTrack','audioTrack'].forEach(id=>$(id).innerHTML='');
  clips.forEach(c=>{
    const el=document.createElement('div'); el.className='clip'+(c.audio?' audio':'')+(c.thumbnail&&!c.audio?' has-thumbnail':'')+(selected===c.id?' selected':'');
    el.style.left=px(c.start)+'px'; el.style.width=Math.max(42,px(c.duration))+'px'; el.title=c.name+' · '+c.duration.toFixed(2)+'s';
    if (c.thumbnail && !c.audio) el.style.backgroundImage=`linear-gradient(90deg,rgba(8,8,8,.35),rgba(8,8,8,.65)),url("${c.thumbnail}")`;
    const label=document.createElement('span');label.className='clip-name';label.textContent=c.name;el.appendChild(label);
    const left=document.createElement('button');left.type='button';left.className='trim-handle left';left.title='Trim start';left.setAttribute('aria-label','Trim clip start');
    const right=document.createElement('button');right.type='button';right.className='trim-handle right';right.title='Trim end';right.setAttribute('aria-label','Trim clip end');
    el.append(left,right);
    el.addEventListener('pointerdown',e=>{
      if(e.target.classList.contains('trim-handle')){
        e.preventDefault();e.stopPropagation();selected=c.id;
        pointerEdit={id:c.id,mode:e.target.classList.contains('left')?'trim-left':'trim-right',x:e.clientX,start:c.start,duration:c.duration,sourceIn:c.sourceIn||0};
        el.setPointerCapture?.(e.pointerId);renderProperties();
      } else if(e.button===0){
        selected=c.id;pointerEdit={id:c.id,mode:'move',x:e.clientX,start:c.start,duration:c.duration,sourceIn:c.sourceIn||0};
        renderProperties();
      }
      renderTimeline();
    });
    el.addEventListener('click',()=>{selected=c.id;renderTimeline();renderProperties();});
    $(c.audio?'audioTrack':'videoTrack').appendChild(el);
  });
  for(const [id, audio] of [['videoTrack',false],['audioTrack',true]]){
    if(!clips.some(c=>c.audio===audio)){const s=document.createElement('span');s.className='drop-label';s.textContent=audio?'Drop audio clips here':'Drop video clips here';$(id).appendChild(s);}
  }
  const contentWidth=Math.max($('trackArea').clientWidth,px(Math.max(1,...clips.map(c=>c.start+c.duration)))+48);
  $('videoTrack').style.width=contentWidth+'px'; $('audioTrack').style.width=contentWidth+'px';
  $('ruler').style.width=contentWidth+'px'; $('ruler').style.backgroundSize=(100*zoom)+'px 100%';
  $('playhead').style.left=px(playheadSeconds)+'px';
}
function renderProperties() {
  const c=clips.find(x=>x.id===selected);
  $('propertiesBody').innerHTML=c
    ? '<div class="prop-name"></div><p class="prop-type"></p><p class="prop-start"></p><p class="prop-duration"></p><p class="prop-source"></p><small class="prop-help">Drag the clip to move it. Drag either edge to trim.</small>'
    : '<div class="empty">Select a timeline clip to view its details.</div>';
  if(c){$('propertiesBody').querySelector('.prop-name').textContent=c.name;$('propertiesBody').querySelector('.prop-type').textContent=c.audio?'Audio clip':'Video clip';$('propertiesBody').querySelector('.prop-start').textContent='Timeline start: '+c.start.toFixed(2)+'s';$('propertiesBody').querySelector('.prop-duration').textContent='Duration: '+c.duration.toFixed(2)+'s';$('propertiesBody').querySelector('.prop-source').textContent='Source in: '+(c.sourceIn||0).toFixed(2)+'s';}
}
async function addMedia(){
  const items=await window.mir.pickMedia();
  for(const m of items){
    let duration=10;
    const probe=document.createElement(isAudio(m.name)?'audio':'video');probe.preload='metadata';probe.src=m.url;
    await new Promise(resolve=>{probe.onloadedmetadata=()=>{if(Number.isFinite(probe.duration))duration=probe.duration;resolve();};probe.onerror=resolve;setTimeout(resolve,1800);});
    const thumbnail = await makeThumbnail({...m,duration});
    media.push({...m,duration,thumbnail});
  }
  renderMedia();if(items.length)toast(items.length+' file(s) imported');
}
function addToTrack(index,track){
  const m=media[index];if(!m)return;const audio=isAudio(m.name);
  if((track==='audio')!==audio){toast(audio?'Audio files belong on the audio track.':'Video files belong on the video track.');return;}
  const end=clips.filter(c=>c.audio===audio).reduce((v,c)=>Math.max(v,c.start+c.duration),0);
  clips.push({id:crypto.randomUUID(),path:m.path,url:m.url,name:m.name,start:end,duration:m.duration,sourceIn:0,sourceDuration:m.duration,thumbnail:m.thumbnail,audio});
  selected=clips[clips.length-1].id;renderTimeline();renderProperties();setPlayhead(end);fitTimeline();
}
['videoTrack','audioTrack'].forEach(id=>{
  const el=$(id);el.addEventListener('dragover',e=>e.preventDefault());
  el.addEventListener('drop',e=>{e.preventDefault();const idx=e.dataTransfer.getData('media-index');if(idx!=='')addToTrack(Number(idx),id==='audioTrack'?'audio':'video');});
});
window.addEventListener('pointermove',e=>{
  if(!pointerEdit)return;const c=clips.find(x=>x.id===pointerEdit.id);if(!c)return;
  const delta=(e.clientX-pointerEdit.x)/(PX_PER_SECOND*zoom);
  if(pointerEdit.mode==='move')c.start=Math.max(0,pointerEdit.start+delta);
  if(pointerEdit.mode==='trim-left'){
    const shift=Math.max(-pointerEdit.start,Math.min(delta,pointerEdit.duration-.15));
    c.start=pointerEdit.start+shift;c.duration=pointerEdit.duration-shift;c.sourceIn=pointerEdit.sourceIn+shift;
  }
  if(pointerEdit.mode==='trim-right')c.duration=Math.max(.15,pointerEdit.duration+delta);
  renderTimeline();renderProperties();
});
window.addEventListener('pointerup',()=>{if(pointerEdit){pointerEdit=null;renderTimeline();}});
$('importBtn').onclick=addMedia;
$('splitBtn').onclick=()=>{
  const c=clips.find(x=>x.id===selected);if(!c){toast('Select a clip first.');return;}
  const local=playheadSeconds-c.start;if(local<=.05||local>=c.duration-.05){toast('Place the playhead inside the selected clip.');return;}
  const second={...c,id:crypto.randomUUID(),start:playheadSeconds,duration:c.duration-local,sourceIn:(c.sourceIn||0)+local};
  c.duration=local;clips.push(second);selected=second.id;renderTimeline();renderProperties();
};
$('deleteBtn').onclick=()=>{if(!selected)return;clips=clips.filter(c=>c.id!==selected);selected=null;renderTimeline();renderProperties();setPlayhead(playheadSeconds);};
$('zoomIn').onclick=()=>{zoom=Math.min(8,zoom*1.25);renderTimeline();};
$('zoomOut').onclick=()=>{zoom=Math.max(.12,zoom/1.25);renderTimeline();};
$('fitBtn').onclick=fitTimeline;
window.addEventListener('resize',()=>{ if (clips.length) fitTimeline(); });
$('trackArea').addEventListener('click',e=>{
  if(e.target.closest('.clip'))return;const r=$('trackArea').getBoundingClientRect();setPlayhead(Math.max(0,(e.clientX-r.left+$('trackArea').scrollLeft)/(PX_PER_SECOND*zoom)));
});
video.addEventListener('timeupdate',()=>{
  const c=clips.find(x=>x.id===video.dataset.clipId);if(!c)return;
  setPlayhead(c.start+video.currentTime-(c.sourceIn||0),false);
  if(video.currentTime>=(c.sourceIn||0)+c.duration-.05){const next=activeVideoAt(c.start+c.duration+.001);if(next){setPlayhead(next.start);if(!video.paused)video.play().catch(()=>{});}}
});
video.addEventListener('play',()=>{clearInterval(playbackTimer);playbackTimer=setInterval(()=>{
  const c=activeVideoAt(playheadSeconds);
  if(c&&video.dataset.clipId!==c.id){setPlayhead(playheadSeconds);video.play().catch(()=>{});}
  if(playheadSeconds>=durationAt(0)){video.pause();clearInterval(playbackTimer);}
},120);});
video.addEventListener('pause',()=>clearInterval(playbackTimer));
$('exportBtn').onclick=async()=>{
  const videoClips=clips.filter(c=>!c.audio).sort((a,b)=>a.start-b.start);
  const audioClips=clips.filter(c=>c.audio).sort((a,b)=>a.start-b.start);
  if(!videoClips.length){toast('Add video clips to the timeline before exporting.');return;}
  const output=await window.mir.saveExportPath();if(!output)return;
  $('status').textContent='Rendering…';$('exportBtn').disabled=true;
  try{
    await window.mir.exportMp4({output,clips:videoClips,audioClips,fps:Number($('fps').value),resolution:$('resolution').value,quality:Number($('quality').value)});
    toast('Export complete: '+output);$('status').textContent='Export complete';
  }catch(e){toast(e.message);$('status').textContent='Export failed';}
  finally{$('exportBtn').disabled=false;}
};
window.mir.onExportProgress(v=>$('status').textContent='Rendering · '+v);
renderMedia();renderTimeline();renderProperties();