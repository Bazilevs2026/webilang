/* Document PiP: a second, muted view of existing camera tracks.
 * No new meeting, capture, SDK registration, audio playback or track ownership. */
(()=>{
 'use strict';
 const el=id=>document.getElementById(id);
 const supported=()=>typeof window.documentPictureInPicture?.requestWindow==='function';
 const joined=()=>api?.self?.roomState==='joined';
 const autoKey='webilang.classroom.mini-auto.v1';
 let w=null,ui=null,opening=false,epoch=0,registered=false,timer=0,noticeTimer=0,latest=null;
 const copies=new Map();
 const auto=el('wlMiniAuto'),main=el('wlMiniClassroom');
 try{auto.checked=localStorage.getItem(autoKey)!=='off';}catch{}
 function status(s){el('wlMiniStatus').textContent=s;}
 function create(d,tag,cls,text){const n=d.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;}
 function detach(t){try{t.video.pause();t.video.srcObject=null;}catch{}t.node.remove();}
 function release(){for(const t of copies.values())detach(t);copies.clear();if(w&&!w.closed){w.clearInterval(timer);w.clearTimeout(noticeTimer);}timer=0;noticeTimer=0;ui=null;w=null;main.setAttribute('aria-pressed','false');}
 function close(){const old=w;release();if(old&&!old.closed)try{old.close();}catch{}}
 function setAuto(enabled){
  if(registered===enabled)return;
  try{navigator.mediaSession?.setActionHandler('enterpictureinpicture',enabled?()=>{if(joined()&&auto.checked&&(api.self.screenShareEnabled===true||shareStarting)&&!w&&!opening)void open(true);}:null);registered=enabled;}catch{registered=false;}
 }
 function refresh(){
  if(!w||w.closed||!ui)return;
  const connected=joined(),self=api?.self,sharing=connected&&self.screenShareEnabled===true;
  ui.live.textContent=connected?(sharing?'● Sharing screen':'● Live'):'Reconnecting…';
  ui.mic.textContent=self?.audioEnabled===true?'Mute mic':'Unmute mic';ui.cam.textContent=self?.videoEnabled===true?'Camera off':'Camera on';
  ui.mic.disabled=!connected||el('micToggle').disabled;ui.cam.disabled=!connected||el('camToggle').disabled;
  ui.stop.hidden=!sharing;ui.stop.disabled=!sharing||el('stopShare').disabled;
  ui.chat.disabled=!connected;
  const wanted=new Set(),entries=[...tiles.entries()].filter(([key,t])=>!t.screen).sort(([a],[b])=>Number(a.startsWith('self:'))-Number(b.startsWith('self:')));
  for(const [key,t] of entries){
   if(!connected)break;wanted.add(key);let c=copies.get(key);
   if(!c){
    const d=w.document,node=create(d,'div','tile'),video=create(d,'video'),placeholder=create(d,'div','placeholder','Camera off'),label=create(d,'div','label');
    video.autoplay=true;video.playsInline=true;video.muted=true;video.defaultMuted=true;video.setAttribute('playsinline','');
    if(key.startsWith('self:'))video.classList.add('mirror');
    node.append(video,placeholder,label);ui.grid.append(node);c={node,video,placeholder,label,track:null};copies.set(key,c);
   }
   c.label.textContent=t.label.textContent.slice(0,100);
   const track=t.video.style.visibility!=='hidden'?(t.video.srcObject?.getVideoTracks?.()[0]||t.track):null;
   const live=track?.readyState==='live'&&track.enabled!==false&&track.muted!==true;
   if(live){
    if(c.track!==track){try{c.video.srcObject=new MediaStream([track]);c.track=track;void c.video.play().catch(()=>{});}catch{c.track=null;}}
    if(c.video.paused)void c.video.play().catch(()=>{});
   }else if(c.track){c.video.srcObject=null;c.track=null;}
   const ready=!!c.track&&c.video.readyState>=2&&c.video.videoWidth>0;
   c.placeholder.hidden=ready;c.video.style.visibility=ready?'visible':'hidden';
   c.placeholder.textContent=live?'Connecting video…':(t.placeholder.textContent||'Camera off');
  }
  for(const [key,c] of copies)if(!wanted.has(key)){detach(c);copies.delete(key);}
  ui.grid.dataset.count=String(wanted.size);
  ui.grid.style.setProperty('--cols',String(wanted.size>1?2:1));
  ui.grid.style.setProperty('--rows',String(Math.max(1,Math.ceil(wanted.size/2))));
  ui.empty.hidden=wanted.size>0;
 }
 function showMessage(m){
  if(!w||w.closed||!ui)return;
  ui.sender.textContent=String(m.displayName||'Participant').slice(0,80);ui.message.textContent=String(m.message||'').slice(0,1500);ui.notice.hidden=false;
  w.clearTimeout(noticeTimer);noticeTimer=w.setTimeout(()=>{if(ui)ui.notice.hidden=true;},16000);
 }
 function incomingChat(m){latest={displayName:m.displayName,message:m.message,time:Date.now()};showMessage(m);}
 function build(win){
  const d=win.document;d.title='Webilang Mini Classroom';d.documentElement.lang='en';
  const style=create(d,'style');style.textContent='*{box-sizing:border-box}html,body{height:100%;margin:0}body{display:flex;flex-direction:column;background:#20382c;color:#f1f6ef;font:13px system-ui,sans-serif;padding:7px;gap:6px;overflow:hidden}header{display:flex;justify-content:space-between;align-items:center;gap:6px;min-height:18px}header strong{font-size:12px;letter-spacing:.04em}header span{font-size:11px;color:#c3dfca}.grid{flex:1;min-height:0;display:grid;grid-template-columns:repeat(var(--cols,1),minmax(0,1fr));grid-template-rows:repeat(var(--rows,1),minmax(0,1fr));gap:5px;overflow:auto}.tile{position:relative;min-height:0;min-width:0;background:#14241d;border-radius:6px;overflow:hidden}.tile video{width:100%;height:100%;object-fit:contain;display:block}.mirror{transform:scaleX(-1)}.placeholder{position:absolute;inset:0;display:grid;place-items:center;padding:8px;font-size:12px;text-align:center}.label{position:absolute;left:4px;bottom:4px;background:#102017dc;border-radius:4px;padding:3px 6px;max-width:95%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px}footer{display:flex;gap:4px;flex-wrap:wrap}button{font:600 11px system-ui;border:0;border-radius:5px;padding:7px 8px;cursor:pointer;background:#dce9dd;color:#234332}button:disabled{opacity:.5;cursor:default}button:focus-visible{outline:2px solid #fff;outline-offset:1px}.stop{background:#a83d42;color:white}.notice{max-height:36%;overflow:auto;background:#f3f6ed;color:#20382c;padding:7px;border-radius:6px;white-space:pre-wrap;overflow-wrap:anywhere}.notice strong{display:block;font-size:11px}.notice button{float:right;padding:2px 6px}p{margin:0}[hidden]{display:none!important}.empty{font-size:12px;text-align:center;padding:16px}';
  d.head.append(style);d.body.replaceChildren();
  const header=create(d,'header'),brand=create(d,'strong','','WEBILANG'),live=create(d,'span','','● Live');header.append(brand,live);
  const grid=create(d,'div','grid'),empty=create(d,'p','empty','Waiting for participants…');
  const notice=create(d,'div','notice'),sender=create(d,'strong'),message=create(d,'p');notice.setAttribute('role','status');
  const dismiss=create(d,'button','','×');dismiss.type='button';dismiss.setAttribute('aria-label','Dismiss chat message');dismiss.onclick=()=>notice.hidden=true;notice.append(dismiss,sender,message);notice.hidden=true;
  const footer=create(d,'footer');
  function button(label,fn,cls){const b=create(d,'button',cls,label);b.type='button';b.onclick=fn;footer.append(b);return b;}
  const mic=button('Mute mic',()=>el('micToggle').click()),cam=button('Camera off',()=>el('camToggle').click()),chat=button('Chat',()=>{window.classroomLayout?.openPanel('chat');window.focus();}),stop=button('Stop sharing',()=>{if(joined()&&api.self.screenShareEnabled===true)el('stopShare').click();},'stop');
  button('Classroom',()=>window.focus());
  d.body.append(header,grid,empty,notice,footer);ui={live,grid,empty,notice,sender,message,mic,cam,chat,stop};
  win.addEventListener('pagehide',()=>{if(w===win)release();},{once:true});
  timer=win.setInterval(refresh,500);refresh();
  if(latest&&Date.now()-latest.time<16000)showMessage(latest);
 }
 async function open(automatic=false){
  if(w&&!w.closed){if(!automatic)w.focus();return true;}
  if(!joined()||opening||!supported())return false;
  opening=true;const g=epoch;
  try{
   // Do not await any other operation before requestWindow: Chrome requires activation.
   const win=await window.documentPictureInPicture.requestWindow({width:420,height:340});
   if(g!==epoch||!joined()){win.close();return false;}
   w=win;build(win);main.setAttribute('aria-pressed','true');status('Mini Classroom is open. Switch to your presentation.');return true;
  }catch(e){if(w)close();if(!automatic){status('Chrome could not open Mini Classroom. Check picture-in-picture permissions, or use Floating video.');window.classroomLayout?.openPanel('settings');}return false;}
  finally{opening=false;}
 }
 function sync(isJoined){
  const ok=!!isJoined&&supported();main.classList.toggle('hidden',!ok);el('wlMiniSettings').classList.toggle('hidden',!supported());
  document.querySelectorAll('[data-mini-classroom]').forEach(b=>b.classList.toggle('hidden',!ok));
  setAuto(ok&&auto.checked&&(api?.self?.screenShareEnabled===true||shareStarting));
  refresh();
 }
 function reset(){++epoch;setAuto(false);close();latest=null;main.classList.add('hidden');}
 auto.onchange=()=>{try{localStorage.setItem(autoKey,auto.checked?'on':'off');}catch{}sync(joined());};
 main.onclick=()=>void open();main.setAttribute('aria-pressed','false');
 window.addEventListener('pagehide',reset);
 window.classroomMini={open,sync,refresh,incomingChat,reset};sync(joined());
})();
