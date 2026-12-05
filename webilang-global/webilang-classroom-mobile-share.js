/* Teacher-approved material sharing via meeting chat. No screen capture. */
(()=>{
 'use strict';
 const el=id=>document.getElementById(id),M=window.WebilangLessonMaterials,P='[WL_MOBILE_SHARE_V1]',MAX=10*1024*1024,TTL=180000;
 const modules=new Map([['jobs','Jobs & Money'],...M.pages.map(x=>[x.id,x.title])]);
 const joined=()=>api?.self?.roomState==='joined',host=()=>!guest&&teacherReady&&joined();
 let since=0,gen=0,local=null,busy=false,presented=null,lastPresent=0,lastSweep=0;
 const requests=new Map(),received=new Map(),seen=new Set();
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
 function form(){
  const file=el('msType').value==='file',pending=!!local&&['pending','approved','uploading'].includes(local.status)&&Date.now()<local.until;
  el('msFileBox').classList.toggle('hidden',!file);el('msModuleBox').classList.toggle('hidden',file);
  for(const id of ['msType','msFile','msModule'])el(id).disabled=pending||busy;
  el('msRequest').disabled=pending||busy||!joined();el('msSend').classList.toggle('hidden',!(local?.status==='approved'&&local.kind==='file'&&Date.now()<local.until));el('msSend').disabled=busy||!joined();
 }
 function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=busy;b.onclick=fn;return b;}
 function renderHost(){
  if(!host())return;const root=el('msRequests'),files=el('msReceived');root.replaceChildren();files.replaceChildren();let n=0,ready=0;
  for(const [id,r] of requests){if(r.status!=='pending'||Date.now()>r.until||!peer(r.sender))continue;n++;const a=document.createElement('article'),title=document.createElement('strong');title.textContent=r.name+' · '+r.label;a.append(title,button('Approve',()=>void decide(id,true)),button('Decline',()=>void decide(id,false)));root.append(a);}
  for(const [id,f] of received){if(Date.now()>f.until||!peer(f.sender))continue;ready++;const a=document.createElement('article'),title=document.createElement('strong');title.textContent=f.name;a.append(title,button('Present to class',()=>void present(id)));files.append(a);}
  if(!n){const p=document.createElement('p');p.className='muted';p.textContent='No pending requests.';root.append(p);}
  el('msBanner').classList.toggle('hidden',!(n||ready));el('msBannerText').textContent=n?n+' material sharing request(s)':ready+' material(s) ready to present';
 }
 function showFile(f){
  const href=validLink(f.link);if(!href)return;presented={...f,link:href};el('room').classList.add('attachment-open');el('msStage').classList.remove('hidden');
  el('msTitle').textContent=cleanName(f.name);el('msClose').textContent=host()?'Stop presenting':'Hide';const root=el('msBody');root.replaceChildren();
  if(f.image){const img=document.createElement('img');img.alt=cleanName(f.name);img.referrerPolicy='no-referrer';img.src=href;root.append(img);}
  else{const p=document.createElement('p');p.textContent='Document shared by a participant. Open it to view it on your device.';root.append(p);}
  const a=document.createElement('a');a.href=href;a.target='_blank';a.rel='noopener noreferrer';a.textContent=f.image?'Open full image':'Open document';root.append(a);
 }
 function hideFile(){presented=null;el('room').classList.remove('attachment-open');el('msStage').classList.add('hidden');el('msBody').replaceChildren();}
 async function stop(){if(host()&&presented){try{await send({action:'stop'});hideFile();}catch{msg('roomStatus','Could not stop presenting. Try again.',true);}}else hideFile();}
 async function decide(id,approved){
  const r=requests.get(id);if(!host()||busy||!r||r.status!=='pending'||Date.now()>r.until||!peer(r.sender))return;
  busy=true;r.status=approved?'approved':'declined';r.until=Date.now()+TTL;renderHost();const g=gen;
  try{
   if(approved&&r.kind==='module'){if(presented){await send({action:'stop'});hideFile();}if(g!==gen)return;if(!await window.classroomMaterials?.openRequested(r.module))throw Error('Could not open module.');}
   if(g!==gen)return;await send({action:'decision',id,target:r.sender,approved});
  }catch(e){if(g===gen){r.status='pending';msg('roomStatus',String(e.message||e),true);}}
  finally{if(g===gen){busy=false;renderHost();}}
 }
 async function present(id){
  const f=received.get(id);if(!host()||busy||!f||!peer(f.sender)||Date.now()>f.until)return;busy=true;const g=gen;renderHost();
  try{await send({action:'present',name:f.name,link:f.link,image:f.image,sender:f.sender});if(g===gen&&host()){showFile(f);received.delete(id);window.classroomLayout?.openPanel('');}}
  catch{if(g===gen)msg('roomStatus','Could not present material. Try again.',true);}
  finally{if(g===gen){busy=false;renderHost();}}
 }
 function receive(m){
  if(!m||typeof m.message!=='string'||!m.message.startsWith(P))return false;
  if(!['text','custom'].includes(m.type)||Array.isArray(m.targetUserIds)&&m.targetUserIds.length||!joined()||!since||typeof m.id!=='string'||seen.has(m.id))return true;
  const t=Number(m.timeMs)||new Date(m.time).getTime()||0;if(!t||t<since-1500||t>Date.now()+60000||Date.now()-t>TTL||m.message.length>10000)return true;
  let p;try{p=JSON.parse(m.message.slice(P.length));}catch{return true;}if(!p||typeof p.action!=='string')return true;
  const sender=String(m.userId||'');if(!sender)return true;
  if(p.action==='request'&&m.type==='text'&&host()){
   const who=peer(sender);if(!who||isRoomTeacher(who)||!validId(p.id)||!['file','module'].includes(p.kind)||p.kind==='module'&&!modules.has(p.module)||requests.has(p.id))return true;
   if([...requests.values()].some(r=>r.sender===sender&&r.status==='pending'&&r.until>Date.now())||requests.size>=100)return true;
   requests.set(p.id,{sender,name:cleanName(who.name||m.displayName),kind:p.kind,module:p.module,label:p.kind==='module'?modules.get(p.module):cleanName(p.label),status:'pending',until:t+TTL});renderHost();
  }else if(p.action==='decision'&&m.type==='text'&&guest&&teacher(sender)&&local?.id===p.id&&identityMatches(api.self,p.target)&&local.status==='pending'){
   if(p.approved===true){local.status=local.kind==='file'?'approved':'complete';local.until=Date.now()+TTL;note(local.kind==='file'?'Approved. Tap Share approved file to upload it.':'Teacher opened your requested module.');if(local.kind==='module')window.classroomLayout?.openPanel('');}
   else{local.status='declined';note('Teacher declined the request.');}form();
  }else if(p.action==='upload'&&m.type==='custom'&&host()){
   const r=requests.get(p.id);if(!r||r.kind!=='file'||r.status!=='approved'||r.sender!==sender||!peer(sender)||Date.now()>r.until)return true;
   const imgs=Array.isArray(m.images)?m.images:[],files=Array.isArray(m.files)?m.files:[];if(imgs.length+files.length!==1)return true;
   const item=imgs[0]||files[0],link=validLink(item?.link);if(!link)return true;
   if(item.size!==undefined&&(!Number.isFinite(Number(item.size))||Number(item.size)>MAX))return true;
   const name=cleanName(item.name||r.label);if(!imgs.length&&!docName(name))return true;
   received.set(p.id,{sender,name,link,image:!!imgs.length,until:Date.now()+TTL});r.status='complete';renderHost();
  }else if(p.action==='present'&&m.type==='text'&&guest&&teacher(sender)&&t>=lastPresent){
   if(!validLink(p.link)||typeof p.name!=='string'||typeof p.image!=='boolean'||(!peer(p.sender)&&!identityMatches(api.self,p.sender)))return true;
   lastPresent=t;showFile({name:cleanName(p.name),link:p.link,image:p.image,sender:p.sender});window.classroomLayout?.openPanel('');
  }else if(p.action==='stop'&&m.type==='text'&&guest&&teacher(sender)&&t>=lastPresent){lastPresent=t;hideFile();}
  seen.add(m.id);if(seen.size>500)seen.delete(seen.values().next().value);return true;
 }
 async function request(){
  if(!guest||busy||!joined()||!roomHostId||!sharePeers().some(isRoomTeacher)){note('Wait for your teacher to join.');return;}
  if(local&&['pending','approved','uploading'].includes(local.status)&&Date.now()<local.until)return;
  const kind=el('msType').value,mod=el('msModule').value,f=el('msFile').files?.[0];
  if(kind==='file'&&!allowedFile(f)){note('Choose a JPEG, PNG, GIF, PDF, PowerPoint, Word or TXT file up to 10 MB.');return;}if(kind==='module'&&!modules.has(mod))return;
  const id=crypto.randomUUID?.()||('material-'+Date.now()+'-'+Math.random().toString(36).slice(2));
  local={id,kind,file:kind==='file'?f:null,module:mod,status:'pending',until:Date.now()+TTL};busy=true;const g=gen;form();note('Waiting for teacher approval…');
  try{await send({action:'request',id,kind,module:mod,label:kind==='file'?cleanName(f.name):''});}
  catch{if(g===gen){local=null;note('Could not send request. Check classroom chat.');}}
  finally{if(g===gen){busy=false;form();}}
 }
 async function upload(){
  const r=local,f=r?.file;if(!guest||busy||!joined()||r?.status!=='approved'||Date.now()>r.until||!allowedFile(f)||!sharePeers().some(isRoomTeacher))return;
  if(typeof chatConnection?.sendCustomMessage!=='function'){note('File sharing is not supported by this meeting.');return;}
  if(!confirm('Upload this file to the meeting service for everyone in this classroom?'))return;
  busy=true;r.status='uploading';const g=gen;form();note('Uploading…');
  try{await chatConnection.sendCustomMessage({type:'custom',message:P+JSON.stringify({action:'upload',id:r.id}),...(imageFile(f)?{images:[f]}:{files:[f]})});
   if(g===gen){r.status='complete';el('msFile').value='';note('Sent. Your teacher can now present the file.');}}
  catch{if(g===gen){r.status='approved';note('Upload failed. Your classroom preset may restrict file sharing. Try again.');}}
  finally{if(g===gen){busy=false;form();}}
 }
 function reset(){++gen;since=0;local=null;busy=false;requests.clear();received.clear();seen.clear();lastPresent=0;hideFile();el('msFile').value='';el('msBanner').classList.add('hidden');el('msRequests').replaceChildren();el('msReceived').replaceChildren();note('');}
 function connected(){since=Date.now();}
 function sync(isJoined){
  if(!isJoined){if(since)reset();return;}if(!since&&chatConnection)connected();
  el('msStudent').classList.toggle('hidden',!guest);el('msHost').classList.toggle('hidden',guest);
  if(presented&&!peer(presented.sender)&&!identityMatches(api.self,presented.sender))hideFile();
  if(Date.now()-lastSweep>1500){lastSweep=Date.now();if(local&&['pending','approved'].includes(local.status)&&Date.now()>local.until){local=null;note('Request expired. Ask the teacher again.');}for(const [id,r] of requests)if(Date.now()>r.until||!peer(r.sender))requests.delete(id);for(const [id,r] of received)if(Date.now()>r.until||!peer(r.sender))received.delete(id);renderHost();}if(guest)form();
 }
 for(const [id,title] of modules)el('msModule').append(new Option(title,id));
 el('msType').onchange=form;el('msRequest').onclick=()=>void request();el('msSend').onclick=()=>void upload();el('msReview').onclick=open;el('msOpen').onclick=open;el('msClose').onclick=()=>void stop();
 window.classroomMobileShare={receive,reset,connected,sync};
})();
