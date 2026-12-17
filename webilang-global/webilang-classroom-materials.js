/* Classroom material synchronization using authenticated SDK chat sender identities. */
(()=>{
 'use strict';
 const M=window.WebilangLessonMaterials,el=id=>document.getElementById(id);
 const V=()=>window.WebilangModuleView;
 const PREFIX='[WL_LESSON_V1]';
 let state=M.initial(),revision=0,lastTime=0,lastId='',busy=false,generation=0,peersKey='',loaded=false,applying=false,replayTimer=0,navObserver=null,followTimer=0,wasConnected=false,connectedAt=0,studentOwner='',closeTimer=0;
 const host=()=>!guest&&controllerReady()&&api?.self?.roomState==='joined';
 const connected=()=>api?.self?.roomState==='joined';
 const frame=el('lessonFrame');
 function say(t){el('lessonControlStatus').textContent=t;}
 function updateSelect(){const select=el('lessonSection');select.replaceChildren();if(state.kind==='page'&&M.pageSections(state.page).length){const list=M.pageSections(state.page);list.forEach(x=>select.append(new Option(x.title,x.id)));select.value=state.pageSection||list[0].id;}else if(state.kind==='slides'){M.slides.forEach((s,i)=>select.append(new Option((i+1)+' · '+s.title,String(i+1))));select.value=String(state.slide+1);}else{M.sections.forEach(x=>select.append(new Option(x.title,x.id)));select.value=state.section;}}
 function studentPresenting(){return guest&&window.classroomMobileShare?.canShareLive?.()===true;}
 function selectModuleTab(){
  if(studentPresenting())return;
  if(!loaded||state.kind!=='module')return;
  try{
   if(frame.contentWindow.location.origin!==location.origin||frame.contentWindow.location.pathname!=='/jobs/a2/index.html')return;
   const doc=frame.contentDocument,tab=doc.querySelector('button[data-tab="'+state.section+'"]');
   if(tab&&!tab.classList.contains('active')){applying=true;try{tab.click();}finally{applying=false;}}
  }catch(e){say('Unable to open the selected module section.');}
 }
 function happinessDoc(){
  if(state.kind!=='page'||state.page!=='happiness')return null;
  try{const u=frame.contentWindow.location;if(u.origin!==location.origin||!['/happiness-c1/','/happiness-c1/index.html'].includes(u.pathname))return null;return frame.contentDocument;}catch{return null;}
 }
 function selectHappinessTab(){
  if(studentPresenting())return;
  const doc=happinessDoc();if(!doc)return;
  const id=state.pageSection||'read',tab=doc.querySelector('.nav button[data-go="'+id+'"]');
  if(tab&&!doc.getElementById(id)?.classList.contains('active')){applying=true;try{tab.click();}finally{applying=false;}}
 }
 function selectArtTab(){if(studentPresenting()||state.kind!=='page'||!['art-lab','art-value'].includes(state.page))return;try{applying=true;V()?.switchTo(frame.contentDocument,state,state.pageSection||M.pageSections(state.page)[0].id);}catch{}finally{applying=false;}}
 function currentPrompt(){
  const doc=happinessDoc();
  if(!doc||state.pageSection!=='speaking')return '';
  const t=doc.getElementById('prompt')?.textContent?.trim()||'';
  return M.happinessPrompts.includes(t)?t:'';
 }
 function detachObserver(){navObserver?.disconnect();navObserver=null;clearTimeout(followTimer);}
 frame.addEventListener('load',()=>{
  loaded=false;detachObserver();window.classroomFollow?.frameLoaded();
  try{
   if(state.kind==='page'&&['art-lab','art-value'].includes(state.page)){loaded=true;const doc=frame.contentDocument;doc.addEventListener('click',e=>{const tab=e.target.closest?.('#nav button[aria-controls]');if(!tab||applying||studentPresenting())return;const id=tab.getAttribute('aria-controls');if(!M.pageSections(state.page).some(x=>x.id===id))return;e.preventDefault();e.stopImmediatePropagation();if(host()&&!busy&&id!==state.pageSection)manual({action:'open_page_section',pageSection:id});},true);selectArtTab();return;}
   const happiness=happinessDoc();
   if(happiness){
    loaded=true;happiness.addEventListener('click',e=>{
     const tab=e.target.closest?.('button[data-go]');if(!tab||applying||studentPresenting())return;const id=tab.dataset.go;
     if(!M.happinessSections.some(x=>x.id===id))return;
     e.preventDefault();e.stopImmediatePropagation();
     if(host()&&!busy&&id!==state.pageSection)manual({action:'open_page_section',pageSection:id});
    },true);selectHappinessTab();return;
   }
   if(frame.contentWindow.location.origin!==location.origin||frame.contentWindow.location.pathname!=='/jobs/a2/index.html')return;
   loaded=true;
   const doc=frame.contentDocument,style=doc.createElement('style');style.textContent='.jfloat, #jCoachFrameHost, [data-tab="mywords"], [data-tab="mygrammar"]{display:none!important}';doc.head.append(style);
   // Direct teacher tab navigation uses the same validated classroom broadcast as the toolbar.
   doc.addEventListener('click',e=>{
    const tab=e.target.closest?.('button[data-tab]');if(!tab||applying||studentPresenting())return;
    const id=tab.dataset.tab;if(!M.sections.some(x=>x.id===id)){e.preventDefault();e.stopImmediatePropagation();return;}
    if(!host()||busy){e.preventDefault();e.stopImmediatePropagation();return;}
    e.preventDefault();e.stopImmediatePropagation();if(id!==state.section)manual({action:'open_section',section:id});
   },true);
   selectModuleTab();
   // Only the shared section is synchronized. Exercise answers remain local; no DOM text is sent.
   const nav=frame.contentDocument.querySelector('header nav');
   if(nav){navObserver=new MutationObserver(()=>{if(applying||state.kind!=='module')return;clearTimeout(followTimer);followTimer=setTimeout(selectModuleTab,120);});navObserver.observe(nav,{subtree:true,attributes:true,attributeFilter:['class'],childList:true});}
  }catch(e){say('Module could not be loaded in this browser.');}
 });
 function render(){
  const open=state.kind!=='closed'&&connected();
  el('lessonStage').classList.toggle('hidden',!open);el('room').classList.toggle('material-open',open);window.classroomLayout?.materialChanged(open);window.classroomFollow?.materialChanged(M.normalize(state));awareness();
  el('lessonNav').classList.toggle('hidden',!host());el('lessonStudentInfo').classList.toggle('hidden',host());
  if(!open){if(!connected()&&state.kind!=='closed')return;if(frame.hasAttribute('src')){detachObserver();frame.removeAttribute('src');loaded=false;}return;}
  const page=state.kind==='page',happiness=page&&state.page==='happiness',art=page&&['art-lab','art-value'].includes(state.page),navigable=happiness||art;
  el('lessonPrev').classList.toggle('hidden',page&&!navigable);el('lessonNext').classList.toggle('hidden',page&&!navigable);el('lessonSection').classList.toggle('hidden',page&&!navigable);
  if(page){const p=M.pages.find(x=>x.id===state.page),section=navigable?M.pageSections(state.page).find(x=>x.id===(state.pageSection||M.pageSections(state.page)[0].id)):null;el('lessonMaterialTitle').textContent=p.title+(section?' · '+section.title:'');el('lessonSlide').classList.add('hidden');frame.classList.remove('hidden');if(frame.getAttribute('src')!==p.path){detachObserver();loaded=false;frame.src=p.path;}else if(happiness)selectHappinessTab();else if(art)selectArtTab();el('lessonClose').disabled=busy;
   if(navigable){updateSelect();const list=M.pageSections(state.page),i=list.indexOf(section);el('lessonPrev').disabled=busy||i===0;el('lessonNext').disabled=busy||i===list.length-1;el('lessonSection').disabled=busy;}return;}
  const module=state.kind==='module';
  el('lessonSlide').classList.toggle('hidden',module);frame.classList.toggle('hidden',!module);
  if(module){
   el('lessonMaterialTitle').textContent='Jobs & Money A2 · '+M.sections.find(x=>x.id===state.section).title;
   if(frame.getAttribute('src')!=='/jobs/a2/index.html'){detachObserver();loaded=false;frame.src='/jobs/a2/index.html';}else selectModuleTab();
  }else{
   const slide=M.slides[state.slide];el('lessonMaterialTitle').textContent='Presentation · '+(state.slide+1)+' / '+M.slides.length;
   const root=el('lessonSlide');root.replaceChildren();const small=document.createElement('small'),h=document.createElement('h2');small.textContent=slide.kicker;h.textContent=slide.title;root.append(small,h);for(const line of slide.lines){const p=document.createElement('p');p.textContent=line;root.append(p);}
  }
  updateSelect();const i=module?M.sections.findIndex(x=>x.id===state.section):state.slide,n=module?M.sections.length:M.slides.length;
  el('lessonPrev').disabled=busy||i===0;el('lessonNext').disabled=busy||i===n-1;el('lessonClose').disabled=busy;el('lessonSection').disabled=busy;
 }
 function scheduleReplay(attempt=0){clearTimeout(replayTimer);const g=generation;replayTimer=setTimeout(()=>{if(g!==generation||!host())return;if(busy||!chatConnection||!chatAllowed()){if(attempt<8)scheduleReplay(attempt+1);return;}void publish(state,true);},900);}
 function sync(){
  awareness();const h=host();el('lessonControls').classList.toggle('hidden',!h);
  el('lessonTakeover').disabled=!el('lessonAI').checked;
  el('lessonModule').disabled=busy||!h;el('lessonPresentation').disabled=busy||!h;document.querySelectorAll('[data-material-page]').forEach(b=>b.disabled=busy||!h);
  if(!connected()){if(wasConnected){wasConnected=false;render();}return;}
  if(!wasConnected){wasConnected=true;connectedAt=Date.now();render();if(h&&(!privateAI||scheduledGroup&&groupController))scheduleReplay();}
  if(h&&(!privateAI||scheduledGroup&&groupController)){const key=sharePeers().map(p=>p.userId||p.id).sort().join('|');if(key!==peersKey){peersKey=key;scheduleReplay();}}
 }
 async function publish(next,replay=false,owner=''){
  if(privateAI&&!scheduledGroup){if(!host()||!M.valid(next))return false;state=M.normalize(next);render();say(state.kind==='closed'?'Material closed.':'Lesson material open.');return true;}
  if(!host()||busy||!M.valid(next)||!chatConnection||!chatAllowed()||typeof chatConnection.sendTextMessage!=='function'){if(!replay)say('Connect to classroom chat before sharing materials.');return false;}
  const g=generation,c=chatConnection;busy=true;sync();render();
  try{
   const packet={v:1,state:next,revision:++revision};
   await c.sendTextMessage(PREFIX+JSON.stringify(packet));
   if(g!==generation||c!==chatConnection||!host())return false;
   state=M.normalize(next);if(!replay)studentOwner=state.kind==='closed'?'':owner;window.classroomMobileShare?.lessonChanged();render();say(state.kind==='closed'?'Sharing stopped.':'Shared with the classroom.');return true;
  }catch(e){if(g===generation)say('Could not share materials. Try again.');return false;}
  finally{if(g===generation){busy=false;sync();render();}}
 }
 function receive(m){
  if(!m||typeof m.message!=='string'||!m.message.startsWith(PREFIX))return false;
  // Never render control messages in chat, including malformed ones.
  if(!guest||!connected()||!roomHostId||m.userId!==roomHostId&&!sharePeers().some(p=>identityMatches(p,roomHostId)&&identityMatches(p,m.userId)))return true;
  try{
   const d=JSON.parse(m.message.slice(PREFIX.length)),t=Number(m.timeMs)||new Date(m.time).getTime()||0,id=String(m.id||'');
   if(d.v!==1||!M.valid(d.state)||!Number.isSafeInteger(d.revision)||d.revision<1||!t||t>Date.now()+60000||!connectedAt||t<connectedAt-1500||Date.now()-t>24*60*60*1000)return true;
   if(t<lastTime||t===lastTime&&(d.revision<revision||d.revision===revision&&id<=lastId))return true;
   lastTime=t;lastId=id;revision=d.revision;state=M.normalize(d.state);window.classroomMobileShare?.lessonChanged();render();
  }catch{}
  return true;
 }
 function reset(){lastRead=null;++generation;wasConnected=false;connectedAt=0;studentOwner='';clearTimeout(closeTimer);busy=false;state=M.initial();revision=0;lastTime=0;lastId='';peersKey='';clearTimeout(replayTimer);el('lessonAI').checked=false;detachObserver();render();say('');}
 function closeRequested(owner){if(!host()||!owner||studentOwner!==owner)return false;clearTimeout(closeTimer);if(busy){const g=generation;closeTimer=setTimeout(()=>{if(g===generation)closeRequested(owner);},250);return true;}studentOwner='';state=M.initial();render();say('Student presentation ended.');if(!privateAI||scheduledGroup&&groupController)scheduleReplay();return true;}
 function manual(action){const next=M.apply(state,action);if(next){if(host()&&window.classroomMobileShare?.nativeHost?.())void window.classroomMobileShare.takeBackNative(false);void publish(next);}}
 el('lessonModule').onclick=()=>manual({action:'open_module',section:'vocab'});
 el('lessonPresentation').onclick=()=>manual({action:'show_presentation',slide:1});
 el('lessonPrev').onclick=()=>manual({action:'previous_page'});el('lessonNext').onclick=()=>manual({action:'next_page'});
 el('lessonClose').onclick=()=>manual({action:'close_materials'});
 el('lessonSection').onchange=()=>manual(state.kind==='slides'?{action:'go_to_slide',slide:Number(el('lessonSection').value)}:state.kind==='page'&&['happiness','art-lab','art-value'].includes(state.page)?{action:'open_page_section',pageSection:el('lessonSection').value}:{action:'open_section',section:el('lessonSection').value});
 el('lessonAI').onchange=()=>{sync();say(el('lessonAI').checked?'AI teacher can navigate Jobs & Money and Happiness.':'You control the materials.');};
 el('lessonTakeover').onclick=()=>{el('lessonAI').checked=false;sync();say('You control the materials.');};
 const root=el('wlOtherMaterials');for(const p of M.pages){const b=document.createElement('button'),sub=document.createElement('span');b.type='button';b.className='wl-material-card';b.dataset.materialPage=p.id;b.textContent=p.title;sub.textContent=p.level;b.append(sub);b.onclick=()=>manual({action:'open_page',page:p.id});root.append(b);}
 el('wlMaterialSearch').oninput=()=>{const q=el('wlMaterialSearch').value.toLowerCase().trim();for(const b of [el('lessonModule'),el('lessonPresentation'),...root.querySelectorAll('button')])b.classList.toggle('hidden',!b.textContent.toLowerCase().includes(q));};
 el('wlOpenUrl').onclick=()=>{try{const u=new URL(el('wlMaterialUrl').value);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error();window.open(u.href,'_blank','noopener,noreferrer');}catch{say('Enter a valid http or https address.');}};
 el('wlOpenFile').onclick=()=>{const f=el('wlMaterialFile').files?.[0];if(!f){say('Choose a file first.');return;}const url=URL.createObjectURL(f);if(/^(application\/pdf|image\/|video\/|audio\/)/.test(f.type))window.open(url,'_blank','noopener,noreferrer');else{const a=document.createElement('a');a.href=url;a.download=f.name;a.click();say('Open the file in its application, then share your screen.');}setTimeout(()=>URL.revokeObjectURL(url),120000);};


 function view(){try{if(frame.classList.contains('hidden')||frame.contentWindow.location.origin!==location.origin)return null;return V()?.view(frame.contentDocument,state)||null;}catch{return null;}}
 function materialReady(){return host()&&state.kind!=='closed'&&!el('lessonStage').classList.contains('hidden')&&!el('room').classList.contains('remote-screen-open')&&!el('room').classList.contains('attachment-open');}
 function visibleMaterial(){
  if(!materialReady()||!el('wlMaterialConsent').checked)return {};
  if(state.kind==='slides'){const s=M.slides[state.slide];return s?{materialConsent:true,visibleMaterial:[s.title,...s.lines].join('\n'),highlightedMaterial:'',materialSection:s.title}:{};}
  try{
   const doc=frame.contentDocument,w=frame.contentWindow,v=view();if(!v||v.privateView)return {};
   const allowed=n=>V().allowed(n,v);
   const inView=r=>[...r.getClientRects()].some(b=>b.bottom>0&&b.top<w.innerHeight&&b.right>0&&b.left<w.innerWidth);
   const parts=[];let len=0;
   // Read only visible text from approved public lesson sections; do not copy field values or hidden answers.
   for(const root of v.roots){const walker=doc.createTreeWalker(root,4);let n;
    while((n=walker.nextNode())&&len<6200){const e=n.parentElement,t=n.nodeValue.trim();if(!t||!allowed(n)||w.getComputedStyle(e).visibility==='hidden')continue;const r=doc.createRange();r.selectNodeContents(n);if(!inView(r))continue;parts.push(t);len+=t.length+1;}
   }
   let highlighted='';const sel=w.getSelection();if(sel&&!sel.isCollapsed&&sel.rangeCount===1){
    const r=sel.getRangeAt(0),root=v.roots.find(x=>x.contains(r.startContainer)&&x.contains(r.endContainer));
    if(root&&allowed(r.startContainer)&&allowed(r.endContainer)&&inView(r)){
     let safe=true;const scan=doc.createTreeWalker(root,4);let n;while((n=scan.nextNode())){if(!allowed(n)&&r.intersectsNode(n)){safe=false;break;}}if(safe)highlighted=sel.toString().trim().slice(0,1600);
    }
   }
   const pointer=window.classroomFollow?.pointedText?.()||'';
   const active=V().activePrompt(doc,v);
   return {materialConsent:true,visibleMaterial:parts.join(' ').slice(0,6500),highlightedMaterial:highlighted,pointedMaterial:pointer.slice(0,800),materialSection:v.name,activeQuestion:active?.question||'',activeQuestionTitle:active?.title||''};
  }catch{return {};}
 }
 let lastRead=null;
 function markRead(section,receipt){lastRead={section:String(section||''),time:Date.now(),state:JSON.stringify(M.normalize(state)),highlight:receipt?.highlightRead===true,question:receipt?.activeQuestionRead===true};awareness();}
 function awareness(){
  const permitted=materialReady(),box=el('wlMaterialLiveConsent'),label=el('wlMaterialLiveStatus'),toggle=el('wlMaterialLive'),v=view();
  box.classList.toggle('hidden',!permitted);toggle.checked=el('wlMaterialConsent').checked;
  const ready=!!v&&!v.privateView||state.kind==='slides';
  const received=lastRead&&Date.now()-lastRead.time<30000&&lastRead.state===JSON.stringify(M.normalize(state))&&lastRead.section===(v?.name||M.slides[state.slide]?.title);
  label.textContent=!permitted?'':!toggle.checked?'AI view off':!ready?'AI view paused · no public section':(received?'AI read last reply · ':'AI view · ')+(v?.name||'Slide')+(received&&lastRead.highlight?' · highlight sent':received&&lastRead.question?' · question sent':window.classroomFollow?.hasSelection?.()?' · highlight selected':'');
  const ask=el('wlAskMaterial');ask.disabled=!permitted||!toggle.checked||!ready||!window.classroomKostya?.canAskMaterial?.();
  el('wlMaterialAwareness').textContent=toggle.checked&&ready&&permitted?'AI can read this lesson section and selected text when responding.':toggle.checked?'No readable public course section.':'AI material reading is off.';
 }
 el('wlMaterialLive').onchange=()=>{lastRead=null;el('wlMaterialConsent').checked=el('wlMaterialLive').checked;awareness();};
 el('wlMaterialConsent').onchange=()=>{lastRead=null;awareness();};
 el('wlAskMaterial').addEventListener('mousedown',e=>e.preventDefault());
 el('wlAskMaterial').onclick=()=>window.classroomKostya?.askMaterial?.();

 window.classroomMaterials={sync,reset,receive,closeRequested,openForTeacher:async id=>{if(!host())return false;const a=id==='jobs'?{action:'open_module',section:'vocab'}:M.pages.some(p=>p.id===id)?{action:'open_page',page:id}:null;const next=a&&M.apply(state,a);return !!next&&await publish(next);},openRequested:async (id,owner)=>{if(!host()||typeof owner!=='string'||!owner)return false;const a=id==='jobs'?{action:'open_module',section:'vocab'}:M.pages.some(p=>p.id===id)?{action:'open_page',page:id}:null;const next=a&&M.apply(state,a);return !!next&&await publish(next,false,owner);},viewState:()=>M.normalize(state),moduleView:view,materialReady,awareness,markRead,materialContext:visibleMaterial,currentTopic:()=>state.kind==='page'?M.pages.find(p=>p.id===state.page).title:state.kind==='module'||state.kind==='slides'?'Jobs & Money':'',aiContext:()=>({allowMaterials:host()&&el('lessonAI').checked&&(state.kind!=='page'||['happiness','art-lab','art-value'].includes(state.page)),materialState:{...state},discussionPrompt:currentPrompt(),...visibleMaterial()}),executeAI:async a=>{if(!host()||!el('lessonAI').checked||busy||window.classroomMobileShare?.nativeHost?.()||el('room').classList.contains('remote-screen-open')||el('room').classList.contains('attachment-open')||(state.kind==='page'&&!['happiness','art-lab','art-value'].includes(state.page)))return false;const next=M.apply(state,a);return !!next&&await publish(next);}};
})();
