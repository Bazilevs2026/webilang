/* Classroom layout only; existing SDK/AI handlers retain ownership of their controls. */
(()=>{
 'use strict';
 const el=id=>document.getElementById(id),room=el('room'),dock=el('wlDock');
 let current='',wasJoined=false,wasMaterial=false,focusKey='',manualFocus=false,remoteScreen=false,lastPeers=[],unread=0,chatSince=0,toastTimer=0,lostConnection=false,fullViewport=0;
 const panels=['invite','chaz','materials','chat','record','settings','mobile-share'];

 // Resize only the local presentation layout; never remount SDK video or lesson frames.
 const workspace=el('classroomWorkspace'),divider=document.createElement('div');
 divider.className='wl-video-divider';divider.setAttribute('role','separator');
 divider.setAttribute('aria-orientation','vertical');divider.setAttribute('aria-label','Resize participant video panel');
 divider.setAttribute('aria-controls','video');divider.tabIndex=0;
 divider.title='Drag to resize video · Double-click to reset';
 workspace.insertBefore(divider,el('video'));
 const widthKey='webilang.classroom.video-width.v1';
 let videoWidth=24,dragId=null;
 try{const saved=Number(localStorage.getItem(widthKey));if(Number.isFinite(saved)&&saved>=10&&saved<=65)videoWidth=saved;}catch{}
 function minWidthPercent(){return Math.min(65,Math.max(10,165/Math.max(1,workspace.getBoundingClientRect().width)*100));}
 function applyVideoWidth(value,persist=false){
  videoWidth=Math.min(65,Math.max(minWidthPercent(),value));
  workspace.style.setProperty('--wl-video-width',videoWidth.toFixed(2)+'%');
  divider.setAttribute('aria-valuemin',String(Math.round(minWidthPercent())));
  divider.setAttribute('aria-valuemax','65');divider.setAttribute('aria-valuenow',String(Math.round(videoWidth)));
  divider.setAttribute('aria-valuetext',Math.round(videoWidth)+'% video width');
  if(persist)try{localStorage.setItem(widthKey,String(videoWidth));}catch{}
 }
 workspace.style.setProperty('--wl-video-width',videoWidth+'%');
 divider.setAttribute('aria-valuemin','10');divider.setAttribute('aria-valuemax','65');divider.setAttribute('aria-valuenow',String(Math.round(videoWidth)));
 function dragMove(e){if(e.pointerId!==dragId)return;const rect=workspace.getBoundingClientRect();if(rect.width>0)applyVideoWidth((rect.right-e.clientX-6)/rect.width*100);}
 function dragEnd(e){if(e.pointerId!==dragId)return;dragId=null;room.classList.remove('wl-resizing-video');if(workspace.getBoundingClientRect().width>0)applyVideoWidth(videoWidth,true);if(divider.hasPointerCapture(e.pointerId))divider.releasePointerCapture(e.pointerId);}
 divider.addEventListener('pointerdown',e=>{if(e.button!==0||dragId!==null)return;e.preventDefault();dragId=e.pointerId;divider.setPointerCapture(e.pointerId);room.classList.add('wl-resizing-video');dragMove(e);});
 divider.addEventListener('pointermove',dragMove);divider.addEventListener('pointerup',dragEnd);divider.addEventListener('pointercancel',dragEnd);divider.addEventListener('lostpointercapture',dragEnd);
 divider.addEventListener('dblclick',()=>applyVideoWidth(24,true));
 divider.addEventListener('keydown',e=>{const step=e.shiftKey?10:3;const v=e.key==='ArrowLeft'?videoWidth+step:e.key==='ArrowRight'?videoWidth-step:e.key==='Home'?minWidthPercent():e.key==='End'?65:e.key==='Enter'?24:null;if(v===null)return;e.preventDefault();applyVideoWidth(v,true);});


 // The screen preview and camera strip are resized independently of the material/sidebar split.
 const heightKey='webilang.classroom.camera-height.v1';
 let cameraHeight=36,screenDivider=null,screenDrag=null,screenGallery=null;
 try{const saved=Number(localStorage.getItem(heightKey));if(Number.isFinite(saved)&&saved>=18&&saved<=65)cameraHeight=saved;}catch{}
 function clampCameraHeight(value){return Math.max(18,Math.min(65,Number.isFinite(value)?value:36));}
 function applyCameraHeight(value,persist=false){
  cameraHeight=clampCameraHeight(value);
  screenGallery?.style.setProperty('--wl-camera-height',cameraHeight.toFixed(2)+'%');
  screenDivider?.setAttribute('aria-valuenow',String(Math.round(cameraHeight)));
  screenDivider?.setAttribute('aria-valuetext',Math.round(cameraHeight)+'% participant video height');
  if(persist)try{localStorage.setItem(heightKey,String(cameraHeight));}catch{}
 }
 function mountScreenDivider(g,stage,grid){
  screenDrag=null;room.classList.remove('wl-resizing-screen');screenGallery=g;
  const d=document.createElement('div');screenDivider=d;d.className='wl-screen-divider';d.tabIndex=0;
  d.setAttribute('role','separator');d.setAttribute('aria-orientation','horizontal');d.setAttribute('aria-label','Resize shared screen and participant videos');
  d.setAttribute('aria-valuemin','18');d.setAttribute('aria-valuemax','65');d.title='Drag up or down · Double-click to reset';
  const label=document.createElement('span');label.textContent='↕ Resize';d.append(label);g.insertBefore(d,grid);
  const controls=document.createElement('div');controls.className='wl-screen-size-actions';
  for(const [name,value] of [['More screen',18],['Balanced',36],['More video',60]]){
   const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=name;b.onclick=()=>applyCameraHeight(value,true);controls.append(b);
  }
  stage.querySelector('.presentation-header')?.append(controls);
  function move(e){if(screenDrag?.id!==e.pointerId||screenDivider!==d)return;const rect=g.getBoundingClientRect();const style=getComputedStyle(g),bottom=parseFloat(style.paddingBottom)||0,top=parseFloat(style.paddingTop)||0,available=rect.height-top-bottom;if(available>0)applyCameraHeight((rect.bottom-bottom-e.clientY-screenDrag.offset)/available*100);}
  function end(e){if(screenDrag?.id!==e.pointerId||screenDivider!==d)return;screenDrag=null;room.classList.remove('wl-resizing-screen');applyCameraHeight(cameraHeight,true);if(d.hasPointerCapture(e.pointerId))d.releasePointerCapture(e.pointerId);}
  d.addEventListener('pointerdown',e=>{if(e.button!==0||screenDrag||screenDivider!==d)return;e.preventDefault();const bounds=d.getBoundingClientRect();screenDrag={id:e.pointerId,offset:bounds.bottom-e.clientY};d.setPointerCapture(e.pointerId);room.classList.add('wl-resizing-screen');});
  d.addEventListener('pointermove',move);d.addEventListener('pointerup',end);d.addEventListener('pointercancel',end);d.addEventListener('lostpointercapture',end);
  d.addEventListener('dblclick',()=>applyCameraHeight(36,true));
  d.addEventListener('keydown',e=>{const step=e.shiftKey?10:3,v=e.key==='ArrowUp'?cameraHeight+step:e.key==='ArrowDown'?cameraHeight-step:e.key==='Home'?18:e.key==='End'?65:e.key==='Enter'?36:null;if(v===null)return;e.preventDefault();applyCameraHeight(v,true);});
  applyCameraHeight(cameraHeight);
 }

 function closeNative(){if(typeof nativeMode!=='undefined'&&nativeMode&&gallery){nativeMode=false;el('video').classList.add('custom-mode');gallery.classList.remove('hidden');el('nativeView').textContent='Native meeting controls';}}
 function open(key){
  if(key&&!panels.includes(key))return;
  if(current==='settings'&&key!=='settings')closeNative();
  if(current==='chat'&&key!=='chat')el('chatText').blur();current=key||'';room.classList.toggle('chat-open',current==='chat');if(current==='chat'){unread=0;updateUnread();dismissToast();}syncChatViewport();room.classList.toggle('dock-open',!!current);dock.classList.toggle('hidden',!current);
  for(const p of panels)el('dock-'+p).classList.toggle('hidden',p!==current);
  document.querySelectorAll('#room [data-dock]').forEach(b=>b.setAttribute('aria-expanded',String(b.dataset.dock===current)));
 }
 document.querySelectorAll('#room [data-dock]').forEach(b=>{b.addEventListener('click',()=>open(current===b.dataset.dock?'':b.dataset.dock));});
 document.querySelectorAll('#room [data-close-dock]').forEach(b=>b.addEventListener('click',()=>open('')));
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&current&&room.classList.contains('live-connected'))open('');});
 function sync(joined){
  joined=!!joined;const teacher=!guest&&controllerReady();
  el('wlToolbar').classList.toggle('hidden',!joined);
  const sharing=joined&&api?.self?.screenShareEnabled===true;el('shareScreen').classList.toggle('hidden',sharing);el('stopShare').classList.toggle('hidden',!sharing);
  el('wlInvite').classList.toggle('hidden',!teacher||privateAI);
  el('wlChaz').classList.toggle('hidden',!teacher);el('wlMaterials').classList.toggle('hidden',!teacher);
  el('wlRecord').classList.toggle('hidden',!recordedRoom||!teacher);
  el('wlLiveLabel').textContent=joined?'Live':'Ready';if(joined)el('newRoom').classList.add('hidden');if(!joined)el('wlParticipantCount').textContent='';
  if(joined&&!wasJoined){lostConnection=false;closeNative();if(current==='invite')open('');}
  if(!joined&&wasJoined){lostConnection=true;open('');dismissToast();}
  el('wlReconnectPrompt').classList.toggle('hidden',!lostConnection||!api||joined);wasJoined=joined;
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
  wasMaterial=isOpen;applyFocus();
 }
 function reset(){screenDrag=null;screenDivider=null;screenGallery=null;room.classList.remove('wl-resizing-screen');open('');lostConnection=false;el('wlReconnectPrompt').classList.add('hidden');wasJoined=false;wasMaterial=false;focusKey='';manualFocus=false;remoteScreen=false;lastPeers=[];unread=0;chatSince=0;dismissToast();updateUnread();room.classList.remove('remote-screen-open');el('wlGridView').classList.add('hidden');if(document.pictureInPictureElement)document.exitPictureInPicture?.().catch(()=>{});el('wlToolbar').classList.add('hidden');el('wlChazIndicator').classList.add('hidden');el('wlRecordingBadge').classList.add('hidden');}
 
 function syncChatViewport(){
  const mobile=matchMedia('(max-width:850px)').matches,v=window.visualViewport;
  const h=Math.round(v?.height||window.innerHeight),top=Math.max(0,Math.round(v?.offsetTop||0));
  const typing=document.activeElement===el('chatText');
  if(!typing)fullViewport=Math.max(h,window.innerHeight);
  else if(!fullViewport)fullViewport=Math.max(h,window.innerHeight);
  const keyboard=mobile&&current==='chat'&&typing&&(fullViewport-h>90||window.innerHeight-h>90||!v);
  room.classList.toggle('chat-keyboard',keyboard);
  if(mobile&&current==='chat'){room.style.setProperty('--wl-visual-height',h+'px');room.style.setProperty('--wl-visual-top',top+'px');}
  else{room.style.removeProperty('--wl-visual-height');room.style.removeProperty('--wl-visual-top');}
 }
 function chatSubmitted(){if(matchMedia('(max-width:850px)').matches){el('chatText').blur();syncChatViewport();}}
 window.visualViewport?.addEventListener('resize',syncChatViewport);window.visualViewport?.addEventListener('scroll',syncChatViewport);
 window.addEventListener('resize',syncChatViewport);
 el('chatText').addEventListener('focus',()=>{fullViewport=Math.max(window.visualViewport?.height||0,window.innerHeight);syncChatViewport();});
 el('chatText').addEventListener('blur',syncChatViewport);
 function updateUnread(){const b=el('wlChatUnread');b.textContent=unread>99?'99+':String(unread);b.classList.toggle('hidden',!unread);}
 function dismissToast(){clearTimeout(toastTimer);el('wlChatToast').classList.add('hidden');el('wlToastText').replaceChildren();}
 function chatConnected(){chatSince=Date.now();unread=0;updateUnread();dismissToast();}
 function incomingChat(m){
  if(!chatSince||api?.self?.roomState!=='joined'||identityMatches(api.self,m.userId)||current==='chat')return;
  const t=Number(m.timeMs)||new Date(m.time).getTime()||0;if(!t||t<chatSince-1500||t>Date.now()+60000)return;
  unread++;updateUnread();el('wlToastSender').textContent=String(m.displayName||'Participant').slice(0,80)+' · Chat';
  const root=el('wlToastText');root.replaceChildren();appendChatText(root,String(m.message).slice(0,1500));el('wlChatToast').classList.remove('hidden');
  clearTimeout(toastTimer);toastTimer=setTimeout(dismissToast,16000);
 }
 el('wlToastDismiss').onclick=dismissToast;el('wlToastOpen').onclick=()=>open('chat');
 function defaultRemote(){return lastPeers.find(p=>isRoomTeacher(p))||lastPeers.find(p=>!/\(AI\)$/i.test(String(p.name||'')))||lastPeers[0];}
 function applyFocus(){
  const grid=camGrid;if(!grid)return;
  const available=[...grid.querySelectorAll('.camera-tile:not(.screen)')];
  if(focusKey&&!available.some(x=>x.dataset.tileKey===focusKey))focusKey='';
  if(!manualFocus&&guest&&matchMedia('(max-width:650px)').matches&&lastPeers.length){const p=defaultRemote();if(p)focusKey=String(p.id)+':camera';}
  const focused=!!focusKey&&!wasMaterial&&!room.classList.contains('attachment-open')&&!remoteScreen&&!gallery?.classList.contains('has-screen')&&available.length>1;
  grid.classList.toggle('focused',focused);let mini=0;
  for(const node of available){const main=focused&&node.dataset.tileKey===focusKey;node.classList.toggle('wl-main-tile',main);if(!main)node.style.setProperty('--wl-mini',String(mini++));node.querySelector('.wl-tile-focus')?.setAttribute('aria-label',main?'Return to gallery':'Focus participant');}
  const b=el('wlGridView');b.classList.toggle('hidden',wasMaterial||remoteScreen||available.length<2);b.textContent=focused?'Gallery':'Focus';el('wlFocusToggle').textContent=focused?'Show gallery':'Focus speaker';
 }
 function focus(key){manualFocus=true;focusKey=focusKey===key?'':key;applyFocus();}
 function toggleFocus(){manualFocus=true;if(focusKey)focusKey='';else{const p=defaultRemote();if(p)focusKey=String(p.id)+':camera';}applyFocus();}
 el('wlGridView').onclick=toggleFocus;el('wlFocusToggle').onclick=toggleFocus;
 function galleryChanged(peers,visibleScreens,ownShare){
  lastPeers=peers;remoteScreen=!!visibleScreens&&!ownShare;room.classList.toggle('remote-screen-open',remoteScreen);applyFocus();
  el('wlPip').disabled=!peers.length;
 }
 async function pip(key){
  const status=el('wlPipStatus'),p=defaultRemote(),t=(key&&tiles.get(key))||(focusKey&&tiles.get(focusKey))||(p&&tiles.get(String(p.id)+':camera')),v=t?.video;
  if(!v||v.readyState<2||!v.videoWidth){open('settings');status.textContent='Turn on the other participant’s video first.';return;}
  try{
   if(document.pictureInPictureElement){await document.exitPictureInPicture();status.textContent='Floating video closed.';return;}
   if(document.pictureInPictureEnabled&&typeof v.requestPictureInPicture==='function'){await v.requestPictureInPicture();status.textContent='Floating video is open. You can now switch apps.';open('');return;}
   if(typeof v.webkitSetPresentationMode==='function'&&v.webkitSupportsPresentationMode?.('picture-in-picture')){v.webkitSetPresentationMode('picture-in-picture');status.textContent='Floating video requested. You can now switch apps.';return;}
   open('settings');status.textContent='Floating video is unavailable in this browser. On Android, try split-screen mode.';
  }catch(e){open('settings');status.textContent='Floating video could not open. Check browser/Android picture-in-picture permission, or use split-screen.';}
 }
 el('wlPip').onclick=()=>pip();el('wlReconnectNow').onclick=()=>el('reconnectRoom').click();
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&api?.self?.roomState==='joined'){try{refreshGallery();void syncChatHistory(chatGeneration);}catch{}}});
 window.classroomLayout={sync,reset,materialChanged,openPanel:open,chatConnected,incomingChat,galleryChanged,focus,pip,chatSubmitted,mountScreenDivider};
 sync(false);
})();
