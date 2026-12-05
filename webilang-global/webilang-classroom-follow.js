/* Ephemeral teacher view sync over SDK signaling; no chat history, no text/answer values.
   Sender identity comes from RealtimeKit 2.2.0's server-set peerId. */
(()=>{
 'use strict';
 const el=id=>document.getElementById(id),frame=el('lessonFrame'),TYPE='WL_FOLLOW_VIEW_V1',flag=el('wlFollowTeacher');
 let channel=null,listener=null,timer=0,doc=null,win=null,cleanup=[],pointer=null,last='',lastSent=0,inflight=false,latest=null,seq=0,lastSeq=0,lastPeer='',lastKey='',receiveAt=0,docReadyAt=0,applying=false,overlay=null;
 const host=()=>!guest&&teacherReady&&api?.self?.roomState==='joined';
 const key=()=>{const s=window.classroomMaterials?.viewState();return s&&['module','page'].includes(s.kind)?JSON.stringify(s):'';};
 function currentDoc(){try{const u=frame.contentWindow?.location;if(!u||u.origin!==location.origin||!key())return null;const d=frame.contentDocument;return d?.body?d:null;}catch{return null;}}
 function validNode(n){const e=n?.nodeType===1?n:n?.parentElement;return !!e&&doc?.body?.contains(e)&&!e.closest('input,textarea,select,button,[contenteditable],script,style,iframe,canvas,video,audio,#wl-follow-overlay,[data-tab="mywords"],[data-tab="mygrammar"],#panel-mywords,#panel-mygrammar');}
 function fingerprint(n){const s=String(n?.nodeType===3?n.nodeValue:n?.textContent||'').slice(0,400);let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
 function path(n){if(!validNode(n))return null;const a=[];while(n&&n!==doc.body){const p=n.parentNode;if(!p||a.length>=24)return null;const i=Array.prototype.indexOf.call(p.childNodes,n);if(i<0||i>5000)return null;a.unshift(i);n=p;}return n===doc.body?a:null;}
 function nodeAt(a){if(!Array.isArray(a)||a.length>24||a.some(i=>!Number.isInteger(i)||i<0||i>5000))return null;let n=doc?.body;for(const i of a){n=n?.childNodes?.[i];if(!n)return null;}return validNode(n)?n:null;}
 function blockAt(x,y){const e=doc.elementFromPoint(x,y);if(!validNode(e))return null;return e.closest('p,h1,h2,h3,h4,li,blockquote,td,th,label,article,section')||e;}
 function fraction(v){return Math.max(0,Math.min(1,Number(v)||0));}
 function scrollState(){
  const root=doc.scrollingElement,sz=Math.max(0,root.scrollHeight-win.innerHeight);let anchor=null;
  for(const y of [.23,.34,.45]){const e=blockAt(win.innerWidth*.5,win.innerHeight*y),p=path(e);if(p&&e.getBoundingClientRect().height>0){const r=e.getBoundingClientRect();anchor={p,h:fingerprint(e),fy:fraction((win.innerHeight*y-r.top)/r.height),vy:y};break;}}
  return {ratio:sz?fraction(root.scrollTop/sz):0,anchor};
 }
 function selectionState(){
  const s=win.getSelection?.();if(!s||s.isCollapsed||s.rangeCount!==1)return null;
  const r=s.getRangeAt(0),a=path(r.startContainer),b=path(r.endContainer);if(!a||!b||r.startContainer.nodeType!==3||r.endContainer.nodeType!==3||s.toString().length>5000)return null;
  return {a,b,start:r.startOffset,end:r.endOffset,ah:fingerprint(r.startContainer),bh:fingerprint(r.endContainer)};
 }
 function cursorState(e){const target=blockAt(e.clientX,e.clientY),p=path(target);if(!p)return null;const r=target.getBoundingClientRect();return {p,h:fingerprint(target),x:fraction((e.clientX-r.left)/Math.max(1,r.width)),y:fraction((e.clientY-r.top)/Math.max(1,r.height))};}
 function on(target,name,fn,opts){target.addEventListener(name,fn,opts);cleanup.push(()=>target.removeEventListener(name,fn,opts));}
 function clearOverlay(){overlay?.remove();overlay=null;try{doc?.defaultView?.CSS?.highlights?.delete('wl-teacher-selection');}catch{}}
 function detachDoc(){for(const f of cleanup)f();cleanup=[];clearOverlay();doc=null;win=null;pointer=null;last='';}
 function attachDoc(){
  const d=currentDoc();if(d===doc)return;detachDoc();if(!d)return;doc=d;win=d.defaultView;docReadyAt=Date.now();
  if(host()){
   on(doc,'pointermove',e=>{pointer=cursorState(e);},{passive:true});
   on(doc,'pointerleave',()=>{pointer=null;},{passive:true});
  }else if(guest){on(win,'scroll',()=>{if(flag.checked&&latest&&!applying)draw(latest);},{passive:true});on(win,'resize',()=>{if(flag.checked&&latest)apply(latest);});}
 }
 function layer(){if(overlay?.isConnected)return overlay;overlay=doc.createElement('div');overlay.id='wl-follow-overlay';overlay.setAttribute('aria-hidden','true');Object.assign(overlay.style,{position:'fixed',inset:'0',pointerEvents:'none',zIndex:'2147483640',overflow:'hidden'});doc.body.append(overlay);return overlay;}
 function rect(r,color,radius='3px'){if(r.width<=0||r.height<=0)return;const n=doc.createElement('div');Object.assign(n.style,{position:'absolute',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',background:color,borderRadius:radius,pointerEvents:'none'});layer().append(n);return n;}
 function draw(packet){
  if(!doc||!flag.checked)return;const l=layer();l.replaceChildren();
  const s=packet.selection;if(s){try{const a=nodeAt(s.a),b=nodeAt(s.b);if(a?.nodeType===3&&b?.nodeType===3&&fingerprint(a)===s.ah&&fingerprint(b)===s.bh&&Number.isInteger(s.start)&&Number.isInteger(s.end)&&s.start>=0&&s.end>=0&&s.start<=a.length&&s.end<=b.length){const r=doc.createRange();r.setStart(a,s.start);r.setEnd(b,s.end);for(const q of [...r.getClientRects()].slice(0,100))rect(q,'rgba(250,198,62,.42)');}}catch{}}
  const c=packet.cursor,n=c&&nodeAt(c.p);if(n?.nodeType===1&&fingerprint(n)===c.h){const r=n.getBoundingClientRect(),x=r.left+fraction(c.x)*r.width,y=r.top+fraction(c.y)*r.height;if(x>=0&&x<win.innerWidth&&y>=0&&y<win.innerHeight){const dot=rect({left:x-5,top:y-5,width:10,height:10},'#b43a36','50%');if(dot)dot.style.boxShadow='0 0 0 3px #fff,0 0 0 5px #b43a36';const label=doc.createElement('span');label.textContent='Teacher';Object.assign(label.style,{position:'absolute',left:Math.min(x+10,win.innerWidth-65)+'px',top:Math.min(y+8,win.innerHeight-22)+'px',background:'#315a42',color:'#fff',font:'11px system-ui',padding:'3px 5px',borderRadius:'4px'});l.append(label);}}
 }
 function apply(packet){
  if(!doc||!flag.checked||packet.key!==key()||!packet.scroll||el('room').classList.contains('remote-screen-open'))return;
  const root=doc.scrollingElement,a=packet.scroll.anchor,n=a&&nodeAt(a.p);
  let y=fraction(packet.scroll.ratio)*Math.max(0,root.scrollHeight-win.innerHeight);
  if(n?.nodeType===1&&fingerprint(n)===a.h){const r=n.getBoundingClientRect();if(r.height>0)y=root.scrollTop+r.top+fraction(a.fy)*r.height-fraction(a.vy)*win.innerHeight;}
  applying=true;try{if(Math.abs(root.scrollTop-y)>3)win.scrollTo({top:Math.max(0,y),behavior:'instant'});draw(packet);}finally{applying=false;}
 }
 function received(e){
  if(!guest||e?.type!==TYPE||typeof e.peerId!=='string'||!roomHostId)return;
  const sender=sharePeers().find(p=>identityMatches(p,e.peerId));
  if(!sender||!isRoomTeacher(sender))return; // reject client-claimed identities
  try{const raw=e.payload?.view;if(typeof raw!=='string'||raw.length>8000)return;const p=JSON.parse(raw);
   if(p.v!==1||typeof p.key!=='string'||p.key!==key()||!Number.isSafeInteger(p.seq)||p.seq<1||!p.scroll)return;
   if(lastPeer!==e.peerId){lastPeer=e.peerId;lastSeq=0;}if(p.seq<=lastSeq)return;lastSeq=p.seq;latest=p;receiveAt=Date.now();attachDoc();apply(p);
  }catch{}
 }
 function send(){
  if(!host()||!channel||!doc||!key()||inflight||!sharePeers().length)return;
  const data={v:1,key:key(),scroll:scrollState(),selection:selectionState(),cursor:pointer},sig=JSON.stringify(data),now=Date.now();
  if(sig===last&&now-lastSent<1600)return;last=sig;lastSent=now;inflight=true;
  const c=channel;Promise.resolve().then(()=>c.broadcastMessage(TYPE,{view:JSON.stringify({...data,seq:++seq})})).catch(()=>{}).finally(()=>{if(c===channel)inflight=false;});
 }
 function pulse(){
  attachDoc();
  if(host()){try{send();}catch{}return;}
  if(guest&&flag.checked&&latest&&Date.now()-receiveAt<6000&&Date.now()-docReadyAt<1800)apply(latest);
  if(guest&&key()){el('wlFollowStatus').textContent=!flag.checked?'Independent view':Date.now()-receiveAt<5000?'Following teacher':'Waiting for teacher view';if(Date.now()-receiveAt>6000)clearOverlay();}
 }
 function reset(){clearInterval(timer);timer=0;if(channel&&listener){try{channel.off('broadcastedMessage',listener);}catch{channel.removeListener?.('broadcastedMessage',listener);}}channel=null;listener=null;inflight=false;detachDoc();latest=null;lastSeq=0;lastPeer='';receiveAt=0;lastKey='';lastSent=0;flag.checked=true;el('wlFollowStatus').textContent='';}
 function sync(joined){
  if(!joined){if(channel)reset();return;}
  const p=api?.participants;if(!p||p===channel)return;if(channel)reset();channel=p;listener=received;channel.on?.('broadcastedMessage',listener);timer=setInterval(pulse,300);pulse();
 }
 function materialChanged(s){const k=key();if(k!==lastKey){lastKey=k;latest=null;receiveAt=0;last='';pointer=null;clearOverlay();}if(!k){detachDoc();el('wlFollowStatus').textContent='';}}
 flag.onchange=()=>{if(!flag.checked){clearOverlay();el('wlFollowStatus').textContent='Independent view';}else if(latest)apply(latest);};
 frame.addEventListener('load',()=>{detachDoc();attachDoc();if(latest)apply(latest);});
 window.classroomFollow={sync,reset,materialChanged,frameLoaded:()=>{detachDoc();attachDoc();}};
})();
