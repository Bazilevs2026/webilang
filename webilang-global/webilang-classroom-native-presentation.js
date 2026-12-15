/* Native, explicitly started module presentation. Ephemeral targeted images; no chat, storage, or full device capture. */
(()=>{
 'use strict';
 const el=id=>document.getElementById(id),frame=el('lessonFrame'),stage=el('lessonStage'),head=stage.querySelector('.lesson-stage-head');
 const TYPE='WL_NATIVE_PRESENT_V1',ACK='WL_NATIVE_PRESENT_ACK_V1',CHUNK=4000,PARTS=12,MAX=CHUNK*PARTS,STALE=18000;
 const joined=()=>api?.self?.roomState==='joined',host=()=>!guest&&!privateAI&&controllerReady()&&joined();
 const localGrant=()=>window.classroomMobileShare?.nativeLocal?.()||null;
 const hostGrant=()=>window.classroomMobileShare?.nativeHost?.()||null;
 const same=(a,b)=>!!a&&!!b&&a.id===b.id&&a.epoch===b.epoch&&a.module===b.module&&a.peerId===b.peerId;
 let channel=null,timer=0,renderPromises=new WeakMap(),captureBusy=false,epoch=0,frameSeq=0,lastSent=0,lastAttempt=0,lastImage='',lastGrant=null,latest=null,pending=null,highest=0,pointer=null,docSeen=null,docCleanup=[],lastError='',hostKey=null,previousDisplay=null,ackAt=0,ackSeq=0,sentSeq=0,receivedParts=0,receivedAt=0,receiveError='',captureState='Connecting',sendError='',retryAt=0,navLatest=null,navSeq=0,navSig='',navSent=0,navBusy=false,navApplied='',grantStarted=0;
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const status=document.createElement('span');status.id='wlNativeStatus';status.className='muted hidden';status.setAttribute('role','status');
 const stop=document.createElement('button');stop.type='button';stop.className='secondary hidden';stop.id='wlNativeStop';stop.textContent='Stop presenting';
 const take=document.createElement('button');take.type='button';take.className='secondary hidden';take.textContent='Take back control';
 stop.onclick=()=>window.classroomMobileShare?.stopNative?.();
 take.onclick=()=>window.classroomMobileShare?.takeBackNative?.();
 const fit=document.createElement('button');fit.type='button';fit.id='wlNativeFit';fit.className='secondary hidden';fit.textContent='Fit all';fit.title='Show the full image without cropping. Fill mode uses the whole area; scroll to see the rest.';
 let fitAll=false,shownGrant=null;
 fit.onclick=()=>{fitAll=!fitAll;fit.textContent=fitAll?'Fill area':'Fit all';fit.setAttribute('aria-pressed',String(fitAll));sizeImage();};
 const diagnostic=document.createElement('span');diagnostic.className='muted hidden';diagnostic.setAttribute('role','status');diagnostic.style.cssText='font-size:11px;flex-basis:100%;overflow-wrap:anywhere;';head.append(status,stop,take,fit,diagnostic);
 const viewer=document.createElement('div');viewer.className='hidden';viewer.style.cssText='flex:1;min-height:0;min-width:0;background:#f4f6f1;display:none;overflow:auto;position:relative;overscroll-behavior:contain;';
 const image=document.createElement('img');image.alt='Student’s shared lesson';image.style.cssText='width:auto;height:auto;max-width:none;max-height:none;display:none;margin:auto;';
 const notice=document.createElement('p');notice.style.cssText='padding:16px;text-align:center;color:#315a42;';viewer.append(image,notice);stage.append(viewer);
 function sizeImage(){
  if(!image.naturalWidth||!image.naturalHeight||!viewer.clientWidth||!viewer.clientHeight)return;
  const x=viewer.clientWidth/image.naturalWidth,y=viewer.clientHeight/image.naturalHeight;
  const scale=fitAll?Math.min(x,y):Math.max(x,y);
  image.style.width=Math.max(1,Math.round(image.naturalWidth*scale))+'px';image.style.height=Math.max(1,Math.round(image.naturalHeight*scale))+'px';
  image.style.marginTop=fitAll?Math.max(0,Math.floor((viewer.clientHeight-image.naturalHeight*scale)/2))+'px':'0';
 }
 image.addEventListener('load',sizeImage);
 if(typeof ResizeObserver==='function')new ResizeObserver(sizeImage).observe(viewer);
 window.addEventListener('resize',sizeImage);
 function restoreFrame(){if(previousDisplay){const [value,priority]=previousDisplay;frame.style.removeProperty('display');if(value)frame.style.setProperty('display',value,priority);previousDisplay=null;}viewer.style.display='none';viewer.classList.add('hidden');image.removeAttribute('src');image.style.display='none';}
 function navigationData(g){
  try{const d=frame.contentDocument,w=frame.contentWindow,v=window.classroomMaterials?.moduleView?.();if(document.visibilityState==='hidden'||!d||!w||w.location.origin!==location.origin||!v||v.privateView||!v.id||!v.roots?.length)return null;const root=d.scrollingElement;if(!root)return null;const max=Math.max(0,root.scrollHeight-w.innerHeight);return {section:String(v.id),ratio:max?Math.max(0,Math.min(1,root.scrollTop/max)):0};}catch{return null;}
 }
 async function sendNavigation(g){
  const now=Date.now();if(navBusy||now-grantStarted<3000||now-navSent<4000||ackAt&&now-ackAt<STALE||api?.self?.screenShareEnabled===true)return;
  const n=navigationData(g);if(!n)return;
  const sig=n.section+':'+Math.round(n.ratio*100);if(sig===navSig&&now-navSent<12000)return;
  navBusy=true;navSent=now;const token=epoch;try{const ok=await window.classroomMobileShare?.sendNavigation?.(g,n.section,n.ratio,++navSeq);if(ok&&token===epoch)navSig=sig;}catch(e){if(token===epoch)sendError='Navigation relay: '+String(e?.message||e).slice(0,80);}finally{navBusy=false;}
 }
 function receiveNavigation(p,sender){
  const g=hostGrant();if(!g||g.id!==p.id||g.epoch!==p.epoch||g.module!==p.module||!sharePeers().some(peer=>peer.id===g.peerId&&identityMatches(peer,sender)))return;
  navLatest={...p,peerId:g.peerId,at:Date.now()};updateUI();
 }
 function applyNavigation(g){
  if(!navLatest||!same(navLatest,g)||Date.now()-navLatest.at>18000)return false;
  try{const d=frame.contentDocument,w=frame.contentWindow,state=window.classroomMaterials?.viewState?.(),V=window.WebilangModuleView;if(!d?.body||w.location.origin!==location.origin||!V||!state)return false;
   if(!V.switchTo(d,state,navLatest.section))return false;
   const v=V.view(d,state);if(!v||v.privateView||v.id!==navLatest.section)return false;
   const key=navLatest.id+':'+navLatest.epoch+':'+navLatest.navSeq;
   if(navApplied!==key){const root=d.scrollingElement;if(!root)return false;w.scrollTo(0,navLatest.ratio*Math.max(0,root.scrollHeight-w.innerHeight));navApplied=key;}
   return true;
  }catch{return false;}
 }
 function withDeadline(promise,ms){let timer;return Promise.race([Promise.resolve(promise),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Lesson image rendering timed out')),ms);})]).finally(()=>clearTimeout(timer));}
 function updateUI(){
  const local=localGrant(),g=hostGrant(),remote=host()&&g&&!el('room').classList.contains('remote-screen-open')&&!el('room').classList.contains('attachment-open');
  const presenting=!!local&&guest;el('room').classList.toggle('wl-native-presenting',presenting);el('room').classList.toggle('wl-native-view',!!remote);
  fit.classList.toggle('hidden',!remote);status.classList.toggle('hidden',!presenting&&!g);stop.classList.toggle('hidden',!presenting);take.classList.toggle('hidden',!g);
  diagnostic.classList.toggle('hidden',!presenting&&!g);if(presenting){diagnostic.textContent='Live view: '+captureState+(sentSeq?' · frame '+sentSeq+' sent':'')+(ackAt&&Date.now()-ackAt<STALE?' · teacher confirmed #'+ackSeq:' · waiting for teacher confirmation')+(sendError?' · '+sendError:'');status.textContent=lastError||(local.visionPending?'AI permission pending':local.vision?'AI access allowed':'Presenting');status.title=lastError||(local.visionPending?'Waiting for the classroom to acknowledge your AI visual permission.':local.vision?'The classroom acknowledged your AI permission. The teacher must also enable visual access.':'Your module is shared with the teacher only.');}
  if(g){status.textContent='Student presenting · '+g.name;diagnostic.textContent='Live view: '+(latest?.image&&same(latest.grant,g)&&Date.now()-latest.at<STALE?'receiving frames':receivedAt?'packets received '+receivedParts+(pending?' · '+pending.parts.size+'/'+pending.total+' parts':''):'no image packets received')+(receiveError?' · '+receiveError:'');}
  if(!remote){shownGrant=null;restoreFrame();return;}
  if(!same(shownGrant,g)){shownGrant=g;fitAll=false;fit.textContent='Fit all';fit.setAttribute('aria-pressed','false');viewer.scrollLeft=0;viewer.scrollTop=0;if(!el('dock-mobile-share').classList.contains('hidden'))window.classroomLayout?.openPanel('');}
  const ok=latest&&same(latest.grant,g)&&latest.image&&Date.now()-latest.at<STALE;
  if(!ok){restoreFrame();const nav=applyNavigation(g);diagnostic.textContent+=nav?' · Following student’s lesson navigation (not live pixels).':' · Local module preview only; awaiting student navigation.';return;}
  if(!previousDisplay)previousDisplay=[frame.style.getPropertyValue('display'),frame.style.getPropertyPriority('display')];
  frame.style.setProperty('display','none','important');viewer.classList.remove('hidden');viewer.style.display='block';
  if(ok){if(image.getAttribute('src')!==latest.image)image.src=latest.image;image.style.display='block';notice.style.display='none';sizeImage();}
  else{image.removeAttribute('src');image.style.display='none';notice.style.display='block';notice.textContent=latest&&same(latest.grant,g)&&latest.paused?'Student view paused · no public lesson section':'Waiting for the student’s live module view…';}
 }
 function clearDoc(){for(const f of docCleanup)f();docCleanup=[];docSeen=null;pointer=null;}
 function trackDoc(d){if(d===docSeen)return;clearDoc();docSeen=d;const move=e=>{pointer={x:e.clientX,y:e.clientY,at:Date.now()};};const leave=()=>{pointer=null;};for(const [n,f] of [['pointermove',move],['pointerdown',move],['pointerleave',leave]]){d.addEventListener(n,f,{passive:true});docCleanup.push(()=>d.removeEventListener(n,f));}}
 function renderer(d){
  const w=d.defaultView;if(typeof w.html2canvas==='function')return Promise.resolve(w.html2canvas);
  if(!renderPromises.has(d)){const p=new Promise((resolve,reject)=>{const script=d.createElement('script');script.src='https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';script.async=true;script.crossOrigin='anonymous';const t=setTimeout(()=>{script.remove();reject(Error('Module view renderer timed out'));},12000);script.onload=()=>{clearTimeout(t);typeof w.html2canvas==='function'?resolve(w.html2canvas):reject(Error('Module view renderer unavailable'));};script.onerror=()=>{clearTimeout(t);script.remove();reject(Error('Module view renderer failed'));};d.head.append(script);}).catch(e=>{renderPromises.delete(d);throw e;});renderPromises.set(d,p);}
  return renderPromises.get(d);
 }
 const privateSelector='[id*="stock" i],[class*="stock" i],[id*="profile" i],[class*="profile" i],[id*="account" i],[class*="account" i],[id*="login" i],[class*="login" i],[id*="password" i],[class*="password" i],[id*="transcript" i],[class*="transcript" i],[id*="record" i],[class*="record" i],[id*="chat" i],[class*="chat" i],[role="dialog"],[aria-hidden="true"],iframe,video,audio,input[type="password"],input[type="email"],input[type="tel"],input[type="file"],input[type="hidden"],[autocomplete*="password" i],[autocomplete*="email" i],[autocomplete*="tel" i]';
 // html2canvas 1.4 does not paint CSS conic gradients. Replace only the
 // public Art Lab wheel's gradient in the capture clone with actual color pixels.
 function paintWheel(d,roots){
  const wheel=d.getElementById('artWheel');if(!wheel||!roots.some(r=>r.contains(wheel))||wheel.closest(privateSelector))return;
  const colors=['#ffcf3f','#a3eccc','#ff8e9f','#b8a1ff','#68c8eb','#ffb96d','#e7e9f4','#f783cc'];
  const layer=d.createElement('canvas'),size=600;layer.width=size;layer.height=size;
  const ctx=layer.getContext('2d');if(!ctx)return;
  for(let i=0;i<colors.length;i++){const start=-Math.PI/2+i*Math.PI/4,end=start+Math.PI/4;ctx.beginPath();ctx.moveTo(size/2,size/2);ctx.arc(size/2,size/2,size/2,start-.001,end+.001);ctx.closePath();ctx.fillStyle=colors[i];ctx.fill();}
  layer.style.cssText='position:absolute;inset:0;width:100%;height:100%;border-radius:50%;pointer-events:none;display:block;';
  wheel.style.setProperty('background','transparent','important');wheel.prepend(layer);
  // Keep the text and hub above the rasterized sectors; wheel rotation remains intact.
  for(const label of wheel.querySelectorAll('.wheel-label,.wheel-hub'))label.style.setProperty('z-index','1','important');
 }
 function maskClone(d){
  const roots=[...d.querySelectorAll('[data-wl-native-public="1"]')];if(!roots.length)throw Error('Public lesson section unavailable');
  const keep=e=>roots.some(r=>r===e||r.contains(e)||e.contains(r));
  for(const e of d.body.querySelectorAll('*')){
   if(!e.style)continue;
   if(!keep(e)){e.style.setProperty('visibility','hidden','important');if(keep(e.parentElement))e.style.setProperty('opacity','0','important');continue;}
   // html2canvas can render hard offset shadows as opaque rectangles.
   // Preserve the actual colors, text, controls and layout, not decorative effects.
   e.style.setProperty('box-shadow','none','important');e.style.setProperty('text-shadow','none','important');e.style.setProperty('backdrop-filter','none','important');
  }
  for(const e of d.querySelectorAll(privateSelector))if(e.style){e.style.setProperty('visibility','hidden','important');e.style.setProperty('opacity','0','important');}
  paintWheel(d,roots);
 }
 function encode(canvas){
  for(const q of [.78,.65,.52,.39,.28]){const data=canvas.toDataURL('image/jpeg',q);if(data.length<=MAX&&data.startsWith('data:image/jpeg;base64,'))return data;}
  const small=document.createElement('canvas'),s=Math.min(1,640/Math.max(canvas.width,canvas.height));small.width=Math.max(1,Math.round(canvas.width*s));small.height=Math.max(1,Math.round(canvas.height*s));const ctx=small.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,small.width,small.height);ctx.drawImage(canvas,0,0,small.width,small.height);for(const q of [.55,.42,.3,.2]){const data=small.toDataURL('image/jpeg',q);if(data.length<=MAX&&data.startsWith('data:image/jpeg;base64,'))return data;}return null;
 }
 function artDrawing(g,v,d,w){
  if(g.module!=='art-lab'||v.id!=='p7')return null;
  const source=d.querySelector('#p7.active canvas#paint.paintcanvas');
  if(!source||!source.width||!source.height||!v.roots.some(r=>r.contains(source))||source.closest(privateSelector))return null;
  const b=source.getBoundingClientRect(),style=w.getComputedStyle(source);
  const vw=Math.max(0,Math.min(w.innerWidth,b.right)-Math.max(0,b.left)),vh=Math.max(0,Math.min(w.innerHeight,b.bottom)-Math.max(0,b.top));
  if(!b.width||!b.height||vw<Math.min(80,b.width*.25)||vh<Math.min(80,b.height*.2)||style.visibility!=='visible'||style.display==='none')return null;
  // Copy the real drawing pixels, not a reconstruction of its HTML surroundings.
  const canvas=document.createElement('canvas'),scale=Math.min(1,1280/source.width,900/source.height),cw=Math.round(source.width*scale),ch=Math.round(source.height*scale);
  const margin=12,header=44;canvas.width=cw+margin*2;canvas.height=ch+header+margin;
  const c=canvas.getContext('2d',{alpha:false});if(!c)return null;
  c.fillStyle='#f8f4eb';c.fillRect(0,0,canvas.width,canvas.height);c.fillStyle='#191919';c.font='bold 17px Arial';c.fillText('ART LAB / Student drawing',margin,27);
  c.fillStyle='#fff';c.fillRect(margin,header,cw,ch);c.drawImage(source,margin,header,cw,ch);c.strokeStyle='#191919';c.lineWidth=2;c.strokeRect(margin,header,cw,ch);
  if(pointer&&Date.now()-pointer.at<2500&&pointer.x>=b.left&&pointer.x<=b.right&&pointer.y>=b.top&&pointer.y<=b.bottom){c.beginPath();c.arc(margin+(pointer.x-b.left)/b.width*cw,header+(pointer.y-b.top)/b.height*ch,5,0,Math.PI*2);c.fillStyle='#bc4039';c.fill();c.strokeStyle='#fff';c.lineWidth=2;c.stroke();}
  return encode(canvas);
 }
 async function snapshot(g,token){
  const v=window.classroomMaterials?.moduleView?.();
  let d,w;try{d=frame.contentDocument;w=frame.contentWindow;if(document.visibilityState==='hidden'){captureState='Keep classroom visible';return null;}if(w.location.origin!==location.origin||!d.body||!w.innerWidth||!w.innerHeight){captureState='Module loading';return null;}if(!v||v.privateView||!v.roots?.length){captureState='No shareable lesson section';return null;}}catch{captureState='Module unavailable';return null;}captureState='Capturing lesson';
  trackDoc(d);const direct=artDrawing(g,v,d,w);if(direct)return direct;
  const render=await renderer(d);if(token!==epoch||!same(localGrant(),g))return null;
  const roots=v.roots.filter(r=>r?.isConnected);if(!roots.length)return null;
  const sw=w.innerWidth,sh=w.innerHeight,sx=w.scrollX,sy=w.scrollY,scale=Math.min(1,900/Math.max(sw,sh));
  const rects=[];try{const selection=w.getSelection();if(selection&&!selection.isCollapsed&&selection.rangeCount===1){const r=selection.getRangeAt(0);if(roots.some(x=>x.contains(r.startContainer)&&x.contains(r.endContainer))&&!r.startContainer.parentElement?.closest(privateSelector)&&!r.endContainer.parentElement?.closest(privateSelector))for(const b of [...r.getClientRects()].slice(0,40))rects.push({x:b.left,y:b.top,w:b.width,h:b.height});}}catch{}
  const saved=roots.map(r=>[r,r.getAttribute('data-wl-native-public')]);for(const r of roots)r.setAttribute('data-wl-native-public','1');
  let canvas;try{canvas=await withDeadline(render(d.documentElement,{x:sx,y:sy,width:sw,height:sh,windowWidth:sw,windowHeight:sh,scrollX:sx,scrollY:sy,scale,backgroundColor:'#ffffff',removeContainer:true,useCORS:true,allowTaint:false,logging:false,imageTimeout:2500,onclone:maskClone}),12000);}
  finally{for(const [r,a] of saved){if(a===null)r.removeAttribute('data-wl-native-public');else r.setAttribute('data-wl-native-public',a);}}
  if(token!==epoch||!same(localGrant(),g)||frame.contentDocument!==d||window.classroomMaterials?.moduleView?.()?.id!==v.id||!canvas?.width||!canvas.height)return null;
  const c=canvas.getContext('2d'),rx=canvas.width/sw,ry=canvas.height/sh;if(!c)return null;
  c.fillStyle='rgba(255,199,49,.35)';for(const b of rects)c.fillRect(b.x*rx,b.y*ry,b.w*rx,b.h*ry);
  if(pointer&&Date.now()-pointer.at<5000&&roots.some(r=>{const b=r.getBoundingClientRect();return pointer.x>=b.left&&pointer.x<=b.right&&pointer.y>=b.top&&pointer.y<=b.bottom;})){const target=d.elementFromPoint(pointer.x,pointer.y);if(target&&!target.closest(privateSelector)){c.beginPath();c.arc(pointer.x*rx,pointer.y*ry,6,0,Math.PI*2);c.fillStyle='#bc4039';c.fill();c.strokeStyle='#fff';c.lineWidth=2;c.stroke();}}
  return encode(canvas);
 }
 async function sendFrame(g,data,token){
  const c=channel,target={participantIds:[g.peerId]},seq=++frameSeq,parts=data?Math.ceil(data.length/CHUNK):1;if(parts>PARTS)throw Error('Frame too large');
  for(let i=0;i<parts;i++){
   if(token!==epoch||c!==channel||!same(localGrant(),g)||api?.self?.screenShareEnabled===true)return false;
   await withDeadline(c.broadcastMessage(TYPE,{packet:JSON.stringify({v:1,id:g.id,epoch:g.epoch,module:g.module,seq,part:i,total:parts,data:data?data.slice(i*CHUNK,(i+1)*CHUNK):'',paused:!data})},target),5000);
   if(i+1<parts)await sleep(350);
  }sentSeq=seq;return true;
 }
 async function capture(g){
  if(captureBusy||!channel||Date.now()-lastAttempt<4500||api?.self?.screenShareEnabled===true)return;
  captureBusy=true;lastAttempt=Date.now();const token=epoch;try{
   const data=await snapshot(g,token);
   if(token!==epoch||!same(localGrant(),g))return;
   if(data)captureState='Image ready';if(data!==lastImage||Date.now()-lastSent>=5000||!ackAt||Date.now()-ackAt>=STALE){if(await sendFrame(g,data,token)){lastImage=data;lastSent=Date.now();sendError='';}}
   lastError=data?'':captureState;
  }catch(e){if(token===epoch){sendError=String(e?.message||e).slice(0,100);lastError='Live view retrying';lastSent=Date.now();}}
  finally{captureBusy=false;}
 }
 function received(e){
  if(e?.type===ACK&&guest){const g=localGrant();if(!g||typeof e.peerId!=='string'||e.peerId!==g.peerId)return;const p=e.payload;if(p?.id===g.id&&p.epoch===g.epoch&&Number.isSafeInteger(p.seq)&&p.seq>0&&p.seq<=frameSeq){ackSeq=Math.max(ackSeq,p.seq);ackAt=Date.now();updateUI();}return;}
  if(!host()||e?.type!==TYPE)return;
  const g=hostGrant();if(!g)return;if(typeof e.peerId!=='string'){receiveError='Sender identity unavailable; frame rejected';return;}if(g.peerId!==e.peerId)return;receivedAt=Date.now();receivedParts++;
  try{
   const raw=e.payload?.packet;if(typeof raw!=='string'||raw.length>CHUNK+1000)return;const p=JSON.parse(raw);
   if(p.v!==1||p.id!==g.id||p.epoch!==g.epoch||p.module!==g.module||!Number.isSafeInteger(p.seq)||p.seq<1||!Number.isInteger(p.total)||p.total<1||p.total>PARTS||!Number.isInteger(p.part)||p.part<0||p.part>=p.total||typeof p.data!=='string'||p.data.length>CHUNK||typeof p.paused!=='boolean')return;
   if(!same(hostKey,g)){hostKey=g;highest=0;pending=null;latest=null;}
   if(p.seq<=highest)return;
   if(p.paused){if(p.total!==1||p.part!==0||p.data!=='')return;highest=p.seq;pending=null;latest={grant:g,paused:true,at:Date.now()};updateUI();return;}
   if(!pending||pending.seq!==p.seq){if(pending&&p.seq<pending.seq)return;pending={seq:p.seq,total:p.total,parts:new Map(),at:Date.now()};}
   if(p.total!==pending.total||Date.now()-pending.at>10000)return;pending.parts.set(p.part,p.data);if(pending.parts.size!==p.total)return;
   const data=Array.from({length:p.total},(_,i)=>pending.parts.get(i)).join('');pending=null;highest=p.seq;
   if(data.length>MAX||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(data))return;
   latest={grant:g,image:data,at:Date.now()};receiveError='';updateUI();if(channel&&Date.now()-retryAt>=500){retryAt=Date.now();Promise.resolve(channel.broadcastMessage(ACK,{id:g.id,epoch:g.epoch,seq:p.seq},{participantIds:[g.peerId]})).catch(()=>{});}
  }catch{}
 }
 function pulse(){
  const g=localGrant(),h=hostGrant();
  if(!same(lastGrant,g)&&!(lastGrant===null&&g===null)){++epoch;lastGrant=g;lastSent=0;lastAttempt=0;lastImage='';lastError='';ackAt=0;ackSeq=0;sentSeq=0;captureState='Connecting';sendError='';navSeq=0;navSig='';navSent=0;grantStarted=Date.now();clearDoc();}
  if(!h||!same(hostKey,h)){hostKey=h;latest=null;pending=null;highest=0;receivedParts=0;receivedAt=0;receiveError='';retryAt=0;navLatest=null;navApplied='';}
  if(g){void sendNavigation(g);void capture(g);}updateUI();
 }
 function reset(){shownGrant=null;fit.classList.add('hidden');el('room').classList.remove('wl-native-presenting','wl-native-view');++epoch;clearInterval(timer);timer=0;if(channel){try{channel.off('broadcastedMessage',received);}catch{channel.removeListener?.('broadcastedMessage',received);}}channel=null;lastGrant=null;hostKey=null;latest=null;pending=null;highest=0;lastSent=0;lastAttempt=0;lastImage='';lastError='';ackAt=0;ackSeq=0;sentSeq=0;receivedParts=0;receivedAt=0;receiveError='';sendError='';captureState='Connecting';retryAt=0;navLatest=null;navSeq=0;navSig='';navSent=0;navApplied='';grantStarted=0;clearDoc();restoreFrame();diagnostic.classList.add('hidden');status.classList.add('hidden');stop.classList.add('hidden');take.classList.add('hidden');}
 function sync(isJoined){if(!isJoined){if(channel)reset();return;}const c=api?.participants;if(!c||c===channel)return;if(channel)reset();channel=c;channel.on?.('broadcastedMessage',received);timer=setInterval(pulse,400);pulse();}
 function visionPeer(){const g=hostGrant();return g&&g.vision?{id:g.peerId,name:g.name,module:g.title,native:true}:null;}
 function visionContext(peer){const g=hostGrant();if(!g||!g.vision||g.peerId!==peer.id||!latest?.image||!same(latest.grant,g)||Date.now()-latest.at>=STALE)return {};return {screenImage:latest.image,screenConsent:true,screenSource:'student-live-module',screenModule:g.title};}
 window.classroomNativePresentation={sync,reset,visionPeer,visionContext,receiveNavigation};
})();