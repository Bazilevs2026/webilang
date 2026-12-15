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


 // Screen sharing: prioritise readable material, with a separate local camera rail.
 const heightKey='webilang.classroom.camera-height.v2',railKey='webilang.classroom.screen-rail.v1',modeKey='webilang.classroom.screen-layout.v1';
 let cameraHeight=24,railWidth=18,screenMode='auto',screenDivider=null,screenDrag=null,screenGallery=null,screenStage=null,screenObserver=null,screenSelect=null,screenExpand=null,screenVisible=false,screenAxis='row';
 const bound=(v,min,max,fallback)=>Math.max(min,Math.min(max,Number.isFinite(v)?v:fallback));
 try{const h=localStorage.getItem(heightKey),w=localStorage.getItem(railKey),m=localStorage.getItem(modeKey);if(h!==null)cameraHeight=bound(Number(h),12,65,24);if(w!==null)railWidth=bound(Number(w),12,45,18);if(['auto','side','below','only'].includes(m))screenMode=m;}catch{}
 function resolvedScreenMode(){const r=screenGallery?.getBoundingClientRect();return screenMode==='auto'?(r&&r.width>=740&&r.width>r.height*1.1?'side':'below'):screenMode;}
 function applyScreenLayout(){
  if(!screenGallery||!screenDivider)return;const mode=resolvedScreenMode();
  screenGallery.dataset.screenLayout=mode;screenAxis=mode==='side'?'col':'row';
  screenGallery.style.setProperty('--wl-camera-height',cameraHeight.toFixed(2)+'%');
  screenGallery.style.setProperty('--wl-screen-camera-width',railWidth.toFixed(2)+'%');
  screenDivider.setAttribute('aria-orientation',screenAxis==='col'?'vertical':'horizontal');
  screenDivider.setAttribute('aria-valuemin','12');screenDivider.setAttribute('aria-valuemax',screenAxis==='col'?'45':'65');
  screenDivider.setAttribute('aria-valuenow',String(Math.round(screenAxis==='col'?railWidth:cameraHeight)));
  screenDivider.setAttribute('aria-valuetext',Math.round(screenAxis==='col'?railWidth:cameraHeight)+'% participant video '+(screenAxis==='col'?'width':'height'));
  screenDivider.title='Drag to resize · Double-click to reset';
  screenDivider.firstElementChild.textContent=screenAxis==='col'?'↔':'↕';
  if(screenSelect)screenSelect.value=screenMode;
  if(screenExpand)screenExpand.textContent=document.fullscreenElement===screenStage?'Exit full screen':'Full screen';
 }
 function resizeScreen(value,persist=false){
  if(screenAxis==='col'){railWidth=bound(value,12,45,18);if(persist)try{localStorage.setItem(railKey,String(railWidth));}catch{}}
  else{cameraHeight=bound(value,12,65,24);if(persist)try{localStorage.setItem(heightKey,String(cameraHeight));}catch{}}
  applyScreenLayout();
 }
 function screenModeSet(mode,persist=false){
  if(!['auto','side','below','only'].includes(mode))return;screenMode=mode;
  if(persist)try{localStorage.setItem(modeKey,mode);}catch{}
  if(mode==='only'&&current)open('');applyScreenLayout();
 }
 function clearScreenResize(){screenDrag=null;room.classList.remove('wl-resizing-screen','wl-resizing-screen-col');}
 function disposeScreenLayout(){
  screenObserver?.disconnect();screenObserver=null;clearScreenResize();
  if(screenStage&&document.fullscreenElement===screenStage)document.exitFullscreen?.().catch(()=>{});
  screenGallery=null;screenStage=null;screenDivider=null;screenSelect=null;screenExpand=null;screenVisible=false;
  room.classList.remove('wl-screen-active','wl-quiet-status','wl-quiet-share');
 }
 function mountScreenDivider(g,stage,grid){
  disposeScreenLayout();screenGallery=g;screenStage=stage;
  const d=document.createElement('div');screenDivider=d;d.className='wl-screen-divider';d.tabIndex=0;
  d.setAttribute('role','separator');d.setAttribute('aria-label','Resize shared screen and participant videos');
  const label=document.createElement('span');d.append(label);g.insertBefore(d,grid);
  const controls=document.createElement('div');controls.className='wl-screen-size-actions';
  const select=document.createElement('select');screenSelect=select;select.setAttribute('aria-label','Screen sharing layout');select.title='Choose screen sharing layout';
  for(const [name,value] of [['Auto layout','auto'],['Videos right','side'],['Videos below','below'],['Screen only','only']])select.append(new Option(name,value));
  select.onchange=()=>screenModeSet(select.value,true);controls.append(select);
  const expand=document.createElement('button');screenExpand=expand;expand.type='button';expand.className='secondary';expand.textContent='Full screen';expand.onclick=async()=>{
   if(document.fullscreenElement===stage){try{await document.exitFullscreen();}catch{}return;}
   if(stage.requestFullscreen&&document.fullscreenEnabled){try{await stage.requestFullscreen();return;}catch{}}
   screenModeSet(screenMode==='only'?'auto':'only',false);
  };controls.append(expand);
  const mini=document.createElement('button');mini.type='button';mini.className='secondary hidden';mini.textContent='Mini Classroom';mini.dataset.miniClassroom='';mini.onclick=()=>void window.classroomMini?.open();controls.append(mini);stage.querySelector('.presentation-header')?.append(controls);
  function move(e){if(screenDrag?.id!==e.pointerId||screenDivider!==d)return;const r=g.getBoundingClientRect(),style=getComputedStyle(g);
   if(screenDrag.axis==='col'){const left=parseFloat(style.paddingLeft)||0,right=parseFloat(style.paddingRight)||0,available=r.width-left-right;if(available>0)resizeScreen((r.right-right-e.clientX-screenDrag.offset)/available*100);}
   else{const bottom=parseFloat(style.paddingBottom)||0,top=parseFloat(style.paddingTop)||0,available=r.height-top-bottom;if(available>0)resizeScreen((r.bottom-bottom-e.clientY-screenDrag.offset)/available*100);}
  }
  function finish(e){if(screenDrag?.id!==e.pointerId||screenDivider!==d)return;clearScreenResize();resizeScreen(screenAxis==='col'?railWidth:cameraHeight,true);if(d.hasPointerCapture(e.pointerId))d.releasePointerCapture(e.pointerId);}
  d.addEventListener('pointerdown',e=>{if(e.button!==0||screenDrag||screenDivider!==d)return;e.preventDefault();const bounds=d.getBoundingClientRect();screenDrag={id:e.pointerId,axis:screenAxis,offset:screenAxis==='col'?bounds.right-e.clientX:bounds.bottom-e.clientY};d.setPointerCapture(e.pointerId);room.classList.add('wl-resizing-screen');room.classList.toggle('wl-resizing-screen-col',screenAxis==='col');});
  d.addEventListener('pointermove',move);d.addEventListener('pointerup',finish);d.addEventListener('pointercancel',finish);d.addEventListener('lostpointercapture',finish);
  d.addEventListener('dblclick',()=>resizeScreen(screenAxis==='col'?18:24,true));
  d.addEventListener('keydown',e=>{const step=e.shiftKey?10:3,col=screenAxis==='col',n=col?railWidth:cameraHeight,v=(col?e.key==='ArrowLeft':e.key==='ArrowUp')?n+step:(col?e.key==='ArrowRight':e.key==='ArrowDown')?n-step:e.key==='Home'?12:e.key==='End'?(col?45:65):e.key==='Enter'?(col?18:24):null;if(v===null)return;e.preventDefault();resizeScreen(v,true);});
  if(typeof ResizeObserver==='function'){screenObserver=new ResizeObserver(()=>{if(!screenDrag)applyScreenLayout();});screenObserver.observe(g);}
  applyScreenLayout();
 }
 document.addEventListener('fullscreenchange',()=>{if(screenStage)applyScreenLayout();});
 window.addEventListener('resize',()=>{if(screenGallery&&!screenDrag)applyScreenLayout();});
 function syncScreenLayout(visible){
  const next=!!visible,changed=next!==screenVisible;screenVisible=next;
  room.classList.toggle('wl-screen-active',next);
  room.classList.toggle('wl-quiet-status',next&&el('roomStatus').textContent.trim()==='Connected · classroom live'&&!el('roomStatus').classList.contains('error'));
  room.classList.toggle('wl-quiet-share',next&&el('wlShareNoticeText').textContent.trim()==='Your screen is being shared.'&&!el('wlShareNotice').classList.contains('error'));
  if(!next&&screenStage&&document.fullscreenElement===screenStage)document.exitFullscreen?.().catch(()=>{});
  if(changed)applyScreenLayout();
 }

 function closeNative(){if(typeof nativeMode!=='undefined'&&nativeMode&&gallery){nativeMode=false;el('video').classList.add('custom-mode');gallery.classList.remove('hidden');el('nativeView').textContent='Native meeting controls';}}
 function open(key){
  if(key&&!panels.includes(key))return;
  if((key==='mobile-share'&&privateAI)||(guest&&key==='materials'))return;
  if(current==='settings'&&key!=='settings')closeNative();
  if(current==='chat'&&key!=='chat')el('chatText').blur();current=key||'';room.classList.toggle('chat-open',current==='chat');if(current==='chat'){unread=0;updateUnread();dismissToast();}syncChatViewport();room.classList.toggle('dock-open',!!current);dock.classList.toggle('hidden',!current);
  for(const p of panels)el('dock-'+p).classList.toggle('hidden',p!==current);
  document.querySelectorAll('#room [data-dock]').forEach(b=>b.setAttribute('aria-expanded',String(b.dataset.dock===current)));
 }
 document.querySelectorAll('#room [data-dock]').forEach(b=>{b.addEventListener('click',()=>open(current===b.dataset.dock?'':b.dataset.dock));});
 document.querySelectorAll('#room [data-close-dock]').forEach(b=>b.addEventListener('click',()=>open('')));
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&current&&room.classList.contains('live-connected'))open('');});
 function sync(joined){
  joined=!!joined;window.classroomMini?.sync(joined);const teacher=!guest&&controllerReady();room.classList.toggle('wl-student',joined&&guest);room.classList.toggle('wl-student-quiet',joined&&guest&&el('roomStatus').textContent.trim()==='Connected · classroom live'&&!el('roomStatus').classList.contains('error'));
  el('wlToolbar').classList.toggle('hidden',!joined);
  const sharing=joined&&api?.self?.screenShareEnabled===true;el('shareScreen').classList.toggle('hidden',sharing);el('stopShare').classList.toggle('hidden',!sharing);
  el('wlInvite').classList.toggle('hidden',!teacher||privateAI);
  el('wlChaz').classList.toggle('hidden',!teacher);el('wlMaterials').classList.toggle('hidden',!joined||!teacher);el('wlMaterials').dataset.dock='materials';
  el('wlRecord').classList.toggle('hidden',!(recordedRoom||transcriptEnabled)||!teacher);
  el('wlLiveLabel').textContent=joined?'Live':'Ready';if(joined)el('newRoom').classList.add('hidden');if(!joined)el('wlParticipantCount').textContent='';
  if(joined&&!wasJoined){lostConnection=false;closeNative();if(current==='invite')open('');}
  if(!joined&&wasJoined){lostConnection=true;open('');dismissToast();}
  el('wlReconnectPrompt').classList.toggle('hidden',!lostConnection||!api||joined);wasJoined=joined;
  const rec=transcriptEnabled||recordedRoom&&(recordingState==='RECORDING'||recordingState==='PAUSED');
  el('wlRecordingBadge').classList.toggle('hidden',!rec);
  el('wlRecordingBadge').textContent=recordingState==='RECORDING'?'● Recording':recordingState==='PAUSED'?'Ⅱ Recording paused'+(transcriptEnabled?' · transcript on':''):transcriptEnabled?'Transcript on':'';
  const s=window.classroomKostya?.displayState?.();
  el('wlChazIndicator').classList.toggle('hidden',!s||!joined);if(s)el('wlChazIndicator').textContent=(window.classroomKostya?.teacherName?.()||'AI teacher')+' · '+s;
  if((current==='mobile-share'&&privateAI)||(!teacher&&['invite','chaz','materials'].includes(current)))open('');
  if(current==='record'&&!recordedRoom&&!transcriptEnabled)open('');
 }
 function materialChanged(isOpen){
  if(isOpen&&!wasMaterial&&current==='materials')open('');
  if(isOpen)closeNative();
  wasMaterial=isOpen;applyFocus();
 }
 function reset(){window.classroomMini?.reset();disposeScreenLayout();open('');lostConnection=false;el('wlReconnectPrompt').classList.add('hidden');wasJoined=false;wasMaterial=false;focusKey='';manualFocus=false;remoteScreen=false;lastPeers=[];unread=0;chatSince=0;dismissToast();updateUnread();room.classList.remove('remote-screen-open');el('wlGridView').classList.add('hidden');if(document.pictureInPictureElement)document.exitPictureInPicture?.().catch(()=>{});el('wlToolbar').classList.add('hidden');el('wlChazIndicator').classList.add('hidden');el('wlRecordingBadge').classList.add('hidden');}
 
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
  if(!chatSince||api?.self?.roomState!=='joined'||identityMatches(api.self,m.userId))return;
  const t=Number(m.timeMs)||new Date(m.time).getTime()||0;if(!t||t<chatSince-1500||t>Date.now()+60000)return;
  window.classroomMini?.incomingChat(m);if(current==='chat')return;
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
  lastPeers=peers;remoteScreen=!!visibleScreens;room.classList.toggle('remote-screen-open',remoteScreen);syncScreenLayout(visibleScreens);applyFocus();window.classroomMini?.refresh();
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
