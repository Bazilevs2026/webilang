/* Classroom layout only; existing SDK/AI handlers retain ownership of their controls. */
(()=>{
 'use strict';
 const el=id=>document.getElementById(id),room=el('room'),dock=el('wlDock');
 let current='',wasJoined=false,wasMaterial=false;
 const panels=['invite','chaz','materials','chat','record','settings'];
 function closeNative(){if(typeof nativeMode!=='undefined'&&nativeMode&&gallery){nativeMode=false;el('video').classList.add('custom-mode');gallery.classList.remove('hidden');el('nativeView').textContent='Native meeting controls';}}
 function open(key){
  if(key&&!panels.includes(key))return;
  if(current==='settings'&&key!=='settings')closeNative();
  current=key||'';room.classList.toggle('dock-open',!!current);dock.classList.toggle('hidden',!current);
  for(const p of panels)el('dock-'+p).classList.toggle('hidden',p!==current);
  document.querySelectorAll('#room [data-dock]').forEach(b=>b.setAttribute('aria-expanded',String(b.dataset.dock===current)));
 }
 document.querySelectorAll('#room [data-dock]').forEach(b=>{b.addEventListener('click',()=>open(current===b.dataset.dock?'':b.dataset.dock));});
 document.querySelectorAll('#room [data-close-dock]').forEach(b=>b.addEventListener('click',()=>open('')));
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&current&&room.classList.contains('live-connected'))open('');});
 function sync(joined){
  joined=!!joined;const teacher=!guest&&teacherReady;
  el('wlToolbar').classList.toggle('hidden',!joined);
  const sharing=joined&&api?.self?.screenShareEnabled===true;el('shareScreen').classList.toggle('hidden',sharing);el('stopShare').classList.toggle('hidden',!sharing);
  el('wlInvite').classList.toggle('hidden',!teacher);
  el('wlChaz').classList.toggle('hidden',!teacher);el('wlMaterials').classList.toggle('hidden',!teacher);
  el('wlRecord').classList.toggle('hidden',!recordedRoom);
  el('wlLiveLabel').textContent=joined?'Live':'Ready';if(joined)el('newRoom').classList.add('hidden');if(!joined)el('wlParticipantCount').textContent='';
  if(joined&&!wasJoined){closeNative();if(current==='invite')open('');}
  if(!joined&&wasJoined)open('');
  wasJoined=joined;
  const rec=recordedRoom&&(recordingState==='RECORDING'||recordingState==='PAUSED'||transcriptEnabled);
  el('wlRecordingBadge').classList.toggle('hidden',!rec);
  el('wlRecordingBadge').textContent=recordingState==='RECORDING'?'● Recording':recordingState==='PAUSED'?'Ⅱ Recording paused'+(transcriptEnabled?' · transcript on':''):transcriptEnabled?'Transcript on':'';
  const s=window.classroomKostya?.displayState?.();
  el('wlChazIndicator').classList.toggle('hidden',!s||!joined);if(s)el('wlChazIndicator').textContent=(window.classroomKostya?.teacherName?.()||'AI teacher')+' · '+s;
  if(!teacher&&['invite','chaz','materials'].includes(current))open('');
  if(current==='record'&&!recordedRoom)open('');
 }
 function materialChanged(isOpen){
  if(isOpen&&!wasMaterial&&current==='materials')open('');
  if(isOpen)closeNative();
  wasMaterial=isOpen;
 }
 function reset(){open('');wasJoined=false;wasMaterial=false;el('wlToolbar').classList.add('hidden');el('wlChazIndicator').classList.add('hidden');el('wlRecordingBadge').classList.add('hidden');}
 window.classroomLayout={sync,reset,materialChanged};
 sync(false);
})();
