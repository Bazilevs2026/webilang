/* One teacher-approved material-sharing grant per connected session.
   Only the host validates and relays presentations, automatically, without a second approval. */
(()=>{
 'use strict';
 const el=id=>document.getElementById(id),M=window.WebilangLessonMaterials,P='[WL_MOBILE_SHARE_V2]',OLD='[WL_MOBILE_SHARE_V1]',MAX=10*1024*1024,TTL=180000;
 const modules=new Map([['jobs','Jobs & Money'],...M.pages.map(x=>[x.id,x.title])]);
 const joined=()=>api?.self?.roomState==='joined',host=()=>!guest&&teacherReady&&joined();
 let since=0,gen=0,local=null,busy=false,presented=null,lastPresent=0,lastSweep=0,queue=Promise.resolve(),hostSeq=0,guestSeq=0;
 const requests=new Map(),seen=new Set();let nativeId='';
 const peer=id=>sharePeers().find(p=>identityMatches(p,id));
 const teacher=id=>host()?identityMatches(api.self,id):!!roomHostId&&(id===roomHostId||!!sharePeers().find(p=>identityMatches(p,id)&&identityMatches(p,roomHostId)));
 const open=()=>window.classroomLayout?.openPanel('mobile-share');
 const note=t=>el('msStatus').textContent=t;
 const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9-]{12,80}$/.test(id);
 const cleanName=v=>String(v||'Material').slice(0,120);
 const imageFile=f=>['image/jpeg','image/png','image/gif'].includes(f?.type);
 const docName=n=>/\.(pdf|pptx?|docx?|txt)$/i.test(n);
 const allowedFile=f=>!!f&&f.size>0&&f.size<=MAX&&(imageFile(f)||docName(f.name));
 const validLink=s=>{try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&u.href.length<=6000?u.href:'';}catch{return '';}};
 const send=async p=>{if(!joined()||!chatConnection||!chatAllowed()||typeof chatConnection.sendTextMessage!=='function')throw Error('Classroom chat is unavailable.');await chatConnection.sendTextMessage(P+JSON.stringify(p));};
 const approved=()=>local?.status==='approved'&&joined()&&!!sharePeers().find(isRoomTeacher);
 // Module grant is explicitly for student-presented materials, including live screen view.
 const canShareLive=()=>!!(guest&&approved()&&local?.liveModule&&modules.has(local.liveModule));
 function currentModule(){const s=window.classroomMaterials?.viewState?.();return s?.kind==='module'?'jobs':s?.kind==='page'?s.page:'';}
 function nativeLocal(){const t=sharePeers().find(isRoomTeacher);if(!canShareLive()||!local.nativeEpoch||!t?.id||currentModule()!==local.liveModule)return null;return {id:local.id,epoch:local.nativeEpoch,module:local.liveModule,peerId:t.id,vision:local.vision===true,visionPending:local.visionPending===true};}
 function nativeHost(){const r=requests.get(nativeId),p=r&&peer(r.sender);if(!host()||!r||r.status!=='approved'||!r.nativeEpoch||!p?.id||!r.liveModule||currentModule()!==r.liveModule)return null;return {id:nativeId,epoch:r.nativeEpoch,module:r.liveModule,peerId:p.id,vision:r.vision===true,name:cleanName(p.name||r.name),title:modules.get(r.liveModule)||'Webilang module'};}
 function followTeacher(){const f=el('wlFollowTeacher');f.checked=true;f.dispatchEvent(new Event('change'));}
 async function takeBackNative(closeMaterials=true){if(!host()||!nativeId)return;const id=nativeId,r=requests.get(id);nativeId='';if(closeMaterials)window.classroomMaterials?.closeRequested?.(id);if(!r)return;const epoch=r.nativeEpoch;r.nativeEpoch=0;r.liveModule=null;r.vision=false;r.wasLive=false;try{await send({action:'native-ended',id,target:r.sender,epoch});}catch{msg('roomStatus','Presentation ended locally; student notification failed.',true);}renderHost();}
 async function stopNative(){if(!guest||!approved()||!local?.nativeEpoch)return;const id=local.id;clearLocalLive();followTeacher();form();note('Presentation stopped.');void stopUnapprovedShare();try{await send({action:'student-stop',id,seq:++guestSeq});}catch{note('Presentation stopped locally; teacher notification failed.');}}
 function screenActive(p){return !!p&&(p.screenShareEnabled===true||(api?.participants?.screenShares?.toArray?.()||[]).some(x=>identityMatches(x,p.id)||identityMatches(x,p.userId)));}
 function studentVisionPeer(){
  if(!host())return null;
  const eligible=[...requests.values()].filter(r=>r.status==='approved'&&r.liveModule&&r.vision===true&&screenActive(peer(r.sender)));
  if(eligible.length!==1)return null;
  const r=eligible[0],p=peer(r.sender);return p?{id:p.id,module:modules.get(r.liveModule)||'Webilang module',name:cleanName(p.name||r.name)}:null;
 }
 function syncLive(){
  const controls=el('msLiveControls');if(!controls)return;
  const ready=canShareLive(),active=api?.self?.screenShareEnabled===true,supported=browserCanShare()&&shareProviderAllowed();
  controls.classList.toggle('hidden',!ready);
  el('msLiveStart').disabled=!ready||!supported||busy||shareStarting||active;el('msLiveStart').classList.toggle('hidden',!supported);
  el('msLiveStop').classList.toggle('hidden',!active||!ready);
  el('msLiveVision').disabled=!ready;
  el('msLiveVision').checked=!!local?.vision;
  el('msLiveHint').textContent=active?'Full screen sharing is on.':ready?(supported?'Your module is presented automatically inside the classroom. Full screen sharing is optional.':'Your Webilang module is presented live inside the classroom. Full phone-screen capture is unavailable in this browser.'):'Choose a module to present.';
 }
 async function setVision(value){
  if(!canShareLive()||!local)return;
  const l=local,g=gen,seq=++guestSeq;l.vision=value===true;l.visionSeq=seq;l.visionPending=true;syncLive();
  try{await send({action:'live-vision',id:l.id,seq,enabled:l.vision});}
  catch{if(g===gen&&local===l&&l.visionSeq===seq){l.vision=false;l.visionPending=false;syncLive();if(value!==true&&local?.nativeEpoch){void stopNative();note('Could not revoke AI permission; native presentation stopped.');}else if(value!==true&&api?.self?.screenShareEnabled===true){try{await api.self.disableScreenShare();}catch{}note('Could not revoke AI permission over the connection. Stop sharing if the live view is still active.');}else note('AI visual permission could not be sent. Try again.');}}
 }
 function clearLocalLive(){
  if(!local)return;
  local.liveModule=null;local.nativeEpoch=0;local.vision=false;local.visionPending=false;local.wasLive=false;syncLive();
 }
 const grant=(id,sender)=>{const r=requests.get(id);return host()&&r?.status==='approved'&&r.sender===sender&&peer(sender)?r:null;};
 function form(){
  const file=el('msType').value==='file',ok=approved(),pending=local?.status==='pending';
  el('msChoices').classList.toggle('hidden',!ok);
  el('msRequest').classList.toggle('hidden',ok);el('msRequest').textContent=pending?'Waiting for teacher…':'Request sharing';
  el('msRequest').disabled=pending||busy||!joined();el('msFileBox').classList.toggle('hidden',!file);el('msModuleBox').classList.toggle('hidden',file);
  for(const id of ['msType','msFile','msModule','msSend','msPresentTeacherOnly'])el(id).disabled=!ok||busy;el('msSend').textContent=file?'Share':'Present with AI';el('msPresentTeacherOnly').classList.toggle('hidden',file);el('msPresentNotice').classList.toggle('hidden',file);syncLive();
 }
 function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;}
 function renderHost(){
  if(!host())return;const root=el('msRequests'),active=el('msReceived');root.replaceChildren();active.replaceChildren();let n=0;
  for(const [id,r] of requests){if(!peer(r.sender))continue;
   if(r.status==='pending'&&Date.now()<r.until){n++;const a=document.createElement('article'),title=document.createElement('strong');title.textContent=r.name+' wants to share';a.append(title,button('Allow sharing',()=>void decide(id,true)),button('Decline',()=>void decide(id,false)));root.append(a);}
   if(r.status==='approved'){const a=document.createElement('article'),title=document.createElement('strong');title.textContent=r.name+' · Sharing allowed';a.append(title,button('Revoke',()=>void revoke(id)));active.append(a);}
  }
  if(!n){const p=document.createElement('p');p.className='muted';p.textContent='No pending requests.';root.append(p);}
  el('msBanner').classList.toggle('hidden',!n);el('msBannerText').textContent=n+' sharing request'+(n===1?'':'s');
 }
 function showFile(f){
  const href=validLink(f.link);if(!href)return;presented={...f,link:href};el('room').classList.add('attachment-open');el('msStage').classList.remove('hidden');
  el('msTitle').textContent=cleanName(f.name);el('msClose').textContent=host()||identityMatches(api.self,f.sender)?'Stop sharing':'Hide';const root=el('msBody');root.replaceChildren();
  if(f.image){const img=document.createElement('img');img.alt=cleanName(f.name);img.referrerPolicy='no-referrer';img.src=href;root.append(img);}
  else{const p=document.createElement('p');p.textContent='Document shared by a participant. Open it to view it on your device.';root.append(p);}
  const a=document.createElement('a');a.href=href;a.target='_blank';a.rel='noopener noreferrer';a.textContent=f.image?'Open full image':'Open document';root.append(a);
 }
 function hideFile(){presented=null;el('room').classList.remove('attachment-open');el('msStage').classList.add('hidden');el('msBody').replaceChildren();}
 function enqueue(fn){const g=gen;queue=queue.catch(()=>{}).then(async()=>{if(g===gen&&host())await fn(g);}).catch(e=>{if(g===gen)msg('roomStatus',String(e.message||e),true);});}
 async function relayStop(g){await send({action:'stop',seq:++hostSeq});if(g===gen)hideFile();}
 async function decide(id,yes){
  const r=requests.get(id);if(!host()||!r||r.status!=='pending'||Date.now()>r.until||!peer(r.sender))return;
  r.status=yes?'approved':'declined';renderHost();const g=gen;
  try{await send({action:'decision',id,target:r.sender,approved:yes});}
  catch{if(g===gen){r.status='pending';renderHost();msg('roomStatus','Could not send permission. Try again.',true);}}
 }
 async function revoke(id){
  const r=requests.get(id);if(!host()||r?.status!=='approved')return;r.status='revoked';if(nativeId===id){nativeId='';window.classroomMaterials?.closeRequested?.(id);}r.nativeEpoch=0;r.vision=false;renderHost();
  const g=gen;try{await send({action:'revoke',id,target:r.sender});if(g===gen&&presented?.sender===r.sender)await relayStop(g);}
  catch{if(g===gen)msg('roomStatus','Permission revoked locally; notification failed.',true);}
 }
 function receive(m){
  if(!m||typeof m.message!=='string')return false;if(m.message.startsWith(OLD))return true;if(!m.message.startsWith(P))return false;
  if(!['text','custom'].includes(m.type)||Array.isArray(m.targetUserIds)&&m.targetUserIds.length||!joined()||!since||typeof m.id!=='string'||seen.has(m.id))return true;
  const t=Number(m.timeMs)||new Date(m.time).getTime()||0;if(!t||t<since-1500||t>Date.now()+60000||Date.now()-t>TTL||m.message.length>10000)return true;
  let p;try{p=JSON.parse(m.message.slice(P.length));}catch{return true;}if(!p||typeof p.action!=='string')return true;
  const sender=String(m.userId||'');if(!sender)return true;
  seen.add(m.id);if(seen.size>1000)seen.delete(seen.values().next().value);
  if(p.action==='request'&&m.type==='text'&&host()){
   const who=peer(sender);if(!who||isRoomTeacher(who)||!validId(p.id)||requests.has(p.id))return true;
   if([...requests.values()].some(r=>r.sender===sender&&(r.status==='approved'||r.status==='pending'&&r.until>Date.now()))||requests.size>=100)return true;
   requests.set(p.id,{sender,name:cleanName(who.name||m.displayName),status:'pending',until:t+TTL,lastSeq:0});renderHost();
  }else if(p.action==='decision'&&m.type==='text'&&guest&&teacher(sender)&&local?.id===p.id&&identityMatches(api.self,p.target)&&local.status==='pending'){
   local.status=p.approved===true?'approved':'declined';note(p.approved===true?'Sharing allowed for this session.':'Teacher declined the request.');form();
  }else if(p.action==='revoke'&&m.type==='text'&&guest&&teacher(sender)&&local?.id===p.id&&identityMatches(api.self,p.target)){
   local.status='revoked';clearLocalLive();note('Teacher ended your sharing permission.');form();void stopUnapprovedShare();
  }else if(p.action==='native-ended'&&m.type==='text'&&guest&&teacher(sender)&&local?.id===p.id&&identityMatches(api.self,p.target)&&local.nativeEpoch===p.epoch){
   clearLocalLive();followTeacher();form();note('Teacher took back control.');void stopUnapprovedShare();
  }else if(host()&&p.action==='native-navigation'&&m.type==='text'){
   const r=grant(p.id,sender);if(!r||nativeId!==p.id||r.nativeEpoch!==p.epoch||r.liveModule!==p.module||!Number.isSafeInteger(p.navSeq)||p.navSeq<1||p.navSeq<=(r.navSeq||0))return true;
   if(typeof p.section!=='string'||p.section.length>40||typeof p.ratio!=='number'||!Number.isFinite(p.ratio)||p.ratio<0||p.ratio>1)return true;
   r.navSeq=p.navSeq;window.classroomNativePresentation?.receiveNavigation?.({id:p.id,epoch:p.epoch,module:p.module,section:p.section,ratio:p.ratio,navSeq:p.navSeq},sender);
  }else if(host()&&p.action==='live-vision'&&m.type==='text'){
   const r=grant(p.id,sender);if(!r||!r.liveModule||typeof p.enabled!=='boolean'||!Number.isSafeInteger(p.seq)||p.seq<=r.lastSeq)return true;
   r.lastSeq=p.seq;r.vision=p.enabled;void send({action:'vision-ack',id:p.id,target:sender,requestSeq:p.seq,enabled:p.enabled}).catch(()=>{});
  }else if(p.action==='vision-ack'&&m.type==='text'&&guest&&teacher(sender)&&local?.id===p.id&&identityMatches(api.self,p.target)&&local.visionSeq===p.requestSeq&&local.vision===p.enabled){
   local.visionPending=false;syncLive();note(p.enabled?'AI visual permission confirmed by the classroom.':'AI visual permission is off.');
  }else if(host()&&['upload','module','student-stop'].includes(p.action)){
   const r=grant(p.id,sender);if(!r||!Number.isSafeInteger(p.seq)||p.seq<=r.lastSeq)return true;
   let f=null;
   if(p.action==='upload'){
    if(m.type!=='custom')return true;const imgs=Array.isArray(m.images)?m.images:[],files=Array.isArray(m.files)?m.files:[];if(imgs.length+files.length!==1)return true;
    const item=imgs[0]||files[0],link=validLink(item?.link);if(!link)return true;
    if(item.size!==undefined&&(!Number.isFinite(Number(item.size))||Number(item.size)>MAX))return true;
    const name=cleanName(item.name||p.name);if(!imgs.length&&!docName(name))return true;f={sender,name,link,image:!!imgs.length};
   }else if(m.type!=='text'||p.action==='module'&&!modules.has(p.module))return true;
   r.lastSeq=p.seq;if(p.action==='module'||p.action==='student-stop'||p.action==='upload'){r.vision=false;r.liveModule=null;r.wasLive=false;r.nativeEpoch=0;if(nativeId===p.id){nativeId='';if(p.action!=='module')window.classroomMaterials?.closeRequested?.(p.id);}}
   enqueue(async g=>{
    if(!grant(p.id,sender))return;
    if(p.action==='upload'){
     await send({action:'present',...f,seq:++hostSeq});if(g===gen&&grant(p.id,sender)){showFile(f);await send({action:'ack',id:p.id,target:sender,ok:true,requestSeq:p.seq});}
    }else if(p.action==='module'){
     const ok=await window.classroomMaterials?.openRequested(p.module,p.id);if(g===gen&&grant(p.id,sender)&&r.lastSeq===p.seq){if(ok){if(nativeId&&nativeId!==p.id)await takeBackNative(false);r.liveModule=p.module;r.vision=p.aiVision===true;r.wasLive=false;r.nativeEpoch=p.seq;r.navSeq=0;nativeId=p.id;}await send({action:'ack',id:p.id,target:sender,ok:!!ok,requestSeq:p.seq,module:ok?p.module:'',aiVision:!!(ok&&r.vision)});}else if(ok)window.classroomMaterials?.closeRequested?.(p.id);
    }else{window.classroomMaterials?.closeRequested?.(p.id);if(presented?.sender===sender)await relayStop(g);}
   });
  }else if(p.action==='ack'&&m.type==='text'&&guest&&teacher(sender)&&identityMatches(api.self,p.target)&&local?.id===p.id&&p.requestSeq===local.awaiting){
   local.awaiting=0;note(p.ok?'Shared with the class.':'Could not present. Try again.');if(p.ok&&p.module&&p.module===local.pendingModule&&modules.has(p.module)){local.liveModule=p.module;local.nativeEpoch=p.requestSeq;local.vision=local.pendingVision===true&&p.aiVision===true;local.visionPending=false;local.wasLive=false;const follow=el('wlFollowTeacher');follow.checked=false;follow.dispatchEvent(new Event('change'));note(local.vision?'Presenting with AI access.':'Presenting to the teacher only.');form();window.classroomLayout?.openPanel('');}else if(p.ok)window.classroomLayout?.openPanel('');local.pendingModule=null;local.pendingVision=false;
  }else if(p.action==='present'&&m.type==='text'&&guest&&teacher(sender)&&Number.isSafeInteger(p.seq)&&p.seq>lastPresent){
   if(!validLink(p.link)||typeof p.name!=='string'||typeof p.image!=='boolean'||(!peer(p.sender)&&!identityMatches(api.self,p.sender)))return true;
   lastPresent=p.seq;showFile({name:cleanName(p.name),link:p.link,image:p.image,sender:p.sender});window.classroomLayout?.openPanel('');
  }else if(p.action==='stop'&&m.type==='text'&&guest&&teacher(sender)&&Number.isSafeInteger(p.seq)&&p.seq>lastPresent){lastPresent=p.seq;hideFile();}
  return true;
 }
 async function request(){
  if(!guest||busy||!joined()||!roomHostId||!sharePeers().some(isRoomTeacher)){note('Wait for your teacher to join.');return;}
  if(approved()||local?.status==='pending')return;
  const id=crypto.randomUUID?.()||('material-'+Date.now()+'-'+Math.random().toString(36).slice(2));
  local={id,status:'pending',until:Date.now()+TTL,awaiting:0};busy=true;const g=gen;form();note('');
  try{await send({action:'request',id});}
  catch{if(g===gen){local=null;note('Could not send request. Try again.');}}
  finally{if(g===gen){busy=false;form();}}
 }
 async function share(withAI=false){
  if(!guest||busy||!approved())return;const kind=el('msType').value,mod=el('msModule').value,f=el('msFile').files?.[0],id=local.id;
  if(kind==='file'&&!allowedFile(f)){note('Choose a supported file up to 10 MB.');return;}
  if(kind==='module'&&!modules.has(mod))return;
  if(kind==='file'&&typeof chatConnection?.sendCustomMessage!=='function'){note('File sharing is not supported by this meeting.');return;}
  if(api?.self?.screenShareEnabled===true){note('Stop your current live view before sharing another material.');return;}clearLocalLive();if(kind==='module'){local.pendingModule=mod;local.pendingVision=withAI===true;}
  busy=true;const g=gen,seq=++guestSeq;local.awaiting=seq;form();note(kind==='file'?'Uploading…':'Opening module…');
  try{
   if(kind==='module')await send({action:'module',id,module:mod,seq,aiVision:withAI===true});
   else await chatConnection.sendCustomMessage({type:'custom',message:P+JSON.stringify({action:'upload',id,seq,name:cleanName(f.name)}),...(imageFile(f)?{images:[f]}:{files:[f]})});
   if(g===gen&&local?.id===id){if(kind==='file')el('msFile').value='';if(local.awaiting===seq)note('Sent. Opening for the class…');}
  }catch{if(g===gen&&local?.id===id){local.awaiting=0;note('Sharing failed. Check classroom permissions and try again.');}}
  finally{if(g===gen){busy=false;form();}}
 }
 async function stop(){
  if(host()&&presented){enqueue(relayStop);return;}
  if(guest&&presented&&identityMatches(api.self,presented.sender)&&approved()){try{await send({action:'student-stop',id:local.id,seq:++guestSeq});}catch{note('Could not stop sharing. Try again.');}return;}
  hideFile();
 }
 function reset(){++gen;since=0;local=null;busy=false;requests.clear();seen.clear();lastPresent=0;hostSeq=0;guestSeq=0;nativeId='';queue=Promise.resolve();hideFile();el('msFile').value='';el('msBanner').classList.add('hidden');el('msRequests').replaceChildren();el('msReceived').replaceChildren();note('');}
 function connected(){since=Date.now();}
 function sync(isJoined){
  if(!isJoined){if(since)reset();return;}if(!since&&chatConnection)connected();
  el('msStudent').classList.toggle('hidden',!guest);el('msHost').classList.toggle('hidden',guest);
  if(presented&&!peer(presented.sender)&&!identityMatches(api.self,presented.sender))hideFile();
  if(guest&&local&&!sharePeers().some(isRoomTeacher)){local=null;note('Teacher disconnected.');void stopUnapprovedShare();}
  if(guest&&local?.liveModule){const active=api?.self?.screenShareEnabled===true;if(active)local.wasLive=true;else if(local.wasLive){local.wasLive=false;if(local.vision&&!local.nativeEpoch)void setVision(false);}}
  if(host()&&nativeId){const active=requests.get(nativeId);if(!active||!peer(active.sender)){const id=nativeId;nativeId='';window.classroomMaterials?.closeRequested?.(id);}}
  if(host())for(const r of requests.values()){const active=screenActive(peer(r.sender));if(active&&r.liveModule)r.wasLive=true;else if(r.wasLive){r.wasLive=false;if(!r.nativeEpoch)r.vision=false;}}
  if(Date.now()-lastSweep>1500){lastSweep=Date.now();if(local?.status==='pending'&&Date.now()>local.until){local=null;note('Request expired. Try again.');}for(const [id,r] of requests)if(!peer(r.sender)||r.status!=='approved'&&(r.status!=='pending'||Date.now()>r.until))requests.delete(id);renderHost();}if(guest)form();
 }
 // Create controls locally so older classroom HTML is safe during deployment.
 const live=document.createElement('section');live.id='msLiveControls';live.className='hidden';live.style.cssText='margin-top:14px;padding-top:12px;border-top:1px solid #dce6d7;';
 const heading=document.createElement('strong');heading.textContent='Your presentation';
 const hint=document.createElement('p');hint.id='msLiveHint';hint.className='muted';
 const openTab=button('Open module in a separate tab',()=>{if(!canShareLive())return;const path=local.liveModule==='jobs'?'/jobs/a2/index.html':M.pages.find(p=>p.id===local.liveModule)?.path;if(path)window.open(path,'_blank','noopener,noreferrer');});
 openTab.className='secondary';
 const consent=document.createElement('label');consent.className='record-choice';const check=document.createElement('input');check.type='checkbox';check.id='msLiveVision';const words=document.createElement('span');words.textContent='Let the AI tutor see my shared module or live view (one image per reply, sent to OpenAI).';consent.append(check,words);check.onchange=()=>void setVision(check.checked);
 const start=button('Optional: share full screen',()=>{if(canShareLive()){window.classroomLayout?.openPanel('');void el('shareScreen').onclick();}});start.id='msLiveStart';
 const end=button('Stop live view',()=>{if(api?.self?.screenShareEnabled)void el('stopShare').onclick();});end.id='msLiveStop';end.className='secondary hidden';
 live.append(heading,hint,openTab,consent,start,end);el('msChoices').append(live);
 for(const [id,title] of modules)el('msModule').append(new Option(title,id));
 el('msType').value='module';
 const teacherOnly=button('Present to teacher only',()=>void share(false));teacherOnly.id='msPresentTeacherOnly';teacherOnly.className='secondary';
 const notice=document.createElement('p');notice.id='msPresentNotice';notice.className='muted';notice.textContent='Present with AI allows the tutor to receive one image of your shared module or optional live view per reply, sent to OpenAI. You can turn access off in Materials at any time.';
 el('msSend').after(teacherOnly,notice);el('msSend').textContent='Present with AI';el('msType').onchange=form;el('msRequest').onclick=()=>void request();el('msSend').onclick=()=>void share(true);el('msReview').onclick=open;el('msOpen').onclick=open;el('msClose').onclick=()=>void stop();
 window.classroomMobileShare={receive,reset,connected,sync,lessonChanged:hideFile,canShareLive,studentVisionPeer,nativeLocal,nativeHost,nativeVision:value=>void setVision(value),stopNative,takeBackNative,sendNavigation:async(g,section,ratio,navSeq)=>{const a=nativeLocal();if(!a||a.id!==g.id||a.epoch!==g.epoch||a.module!==g.module||typeof section!=='string'||section.length>40||!Number.isFinite(ratio)||ratio<0||ratio>1||!Number.isSafeInteger(navSeq)||navSeq<1)return false;await send({action:'native-navigation',id:a.id,epoch:a.epoch,module:a.module,section,ratio,navSeq});return true;}};
})();
