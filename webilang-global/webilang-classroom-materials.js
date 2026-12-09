/* Classroom material synchronization using authenticated SDK chat sender identities. */
(()=>{
 'use strict';
 const M=window.WebilangLessonMaterials,el=id=>document.getElementById(id);
 const PREFIX='[WL_LESSON_V1]';
 let state=M.initial(),revision=0,lastTime=0,lastId='',busy=false,generation=0,peersKey='',loaded=false,applying=false,replayTimer=0,navObserver=null,followTimer=0,wasConnected=false;
 const host=()=>!guest&&controllerReady()&&api?.self?.roomState==='joined';
 const connected=()=>api?.self?.roomState==='joined';
 const frame=el('lessonFrame');
 function say(t){el('lessonControlStatus').textContent=t;}
 function updateSelect(){const select=el('lessonSection');select.replaceChildren();if(state.kind==='page'&&state.page==='happiness'){M.happinessSections.forEach(x=>select.append(new Option(x.title,x.id)));select.value=state.pageSection||'read';}else if(state.kind==='slides'){M.slides.forEach((s,i)=>select.append(new Option((i+1)+' · '+s.title,String(i+1))));select.value=String(state.slide+1);}else{M.sections.forEach(x=>select.append(new Option(x.title,x.id)));select.value=state.section;}}
 function selectModuleTab(){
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
  const doc=happinessDoc();if(!doc)return;
  const id=state.pageSection||'read',tab=doc.querySelector('.nav button[data-go="'+id+'"]');
  if(tab&&!doc.getElementById(id)?.classList.contains('active')){applying=true;try{tab.click();}finally{applying=false;}}
 }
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
   const happiness=happinessDoc();
   if(happiness){
    loaded=true;happiness.addEventListener('click',e=>{
     const tab=e.target.closest?.('button[data-go]');if(!tab||applying)return;const id=tab.dataset.go;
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
    const tab=e.target.closest?.('button[data-tab]');if(!tab||applying)return;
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
  el('lessonStage').classList.toggle('hidden',!open);el('room').classList.toggle('material-open',open);window.classroomLayout?.materialChanged(open);window.classroomFollow?.materialChanged(M.normalize(state));
  el('lessonNav').classList.toggle('hidden',!host());el('lessonStudentInfo').classList.toggle('hidden',host());
  if(!open){if(!connected()&&state.kind!=='closed')return;if(frame.hasAttribute('src')){detachObserver();frame.removeAttribute('src');loaded=false;}return;}
  const page=state.kind==='page',happiness=page&&state.page==='happiness';
  el('lessonPrev').classList.toggle('hidden',page&&!happiness);el('lessonNext').classList.toggle('hidden',page&&!happiness);el('lessonSection').classList.toggle('hidden',page&&!happiness);
  if(page){const p=M.pages.find(x=>x.id===state.page),section=happiness?M.happinessSections.find(x=>x.id===(state.pageSection||'read')):null;el('lessonMaterialTitle').textContent=p.title+(section?' · '+section.title:'');el('lessonSlide').classList.add('hidden');frame.classList.remove('hidden');if(frame.getAttribute('src')!==p.path){detachObserver();loaded=false;frame.src=p.path;}else if(happiness)selectHappinessTab();el('lessonClose').disabled=busy;
   if(happiness){updateSelect();const i=M.happinessSections.indexOf(section);el('lessonPrev').disabled=busy||i===0;el('lessonNext').disabled=busy||i===M.happinessSections.length-1;el('lessonSection').disabled=busy;}return;}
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
 function sync(){
  const h=host();el('lessonControls').classList.toggle('hidden',!h);
  el('lessonTakeover').disabled=!el('lessonAI').checked;
  el('lessonModule').disabled=busy||!h;el('lessonPresentation').disabled=busy||!h;document.querySelectorAll('[data-material-page]').forEach(b=>b.disabled=busy||!h);
  if(!connected()){if(wasConnected){wasConnected=false;render();}return;}
  if(!wasConnected){wasConnected=true;render();if(h&&state.kind!=='closed'){clearTimeout(replayTimer);replayTimer=setTimeout(()=>{if(host()&&!busy)void publish(state,true);},900);}}
  if(h){const key=sharePeers().map(p=>p.userId||p.id).sort().join('|');if(key!==peersKey){peersKey=key;clearTimeout(replayTimer);if(state.kind!=='closed')replayTimer=setTimeout(()=>{if(host()&&!busy)void publish(state,true);},900);}}
 }
 async function publish(next,replay=false){
  if(privateAI){if(!host()||!M.valid(next))return false;state=M.normalize(next);render();say(state.kind==='closed'?'Material closed.':'Lesson material open.');return true;}
  if(!host()||busy||!M.valid(next)||!chatConnection||!chatAllowed()||typeof chatConnection.sendTextMessage!=='function'){if(!replay)say('Connect to classroom chat before sharing materials.');return false;}
  const g=generation,c=chatConnection;busy=true;sync();render();
  try{
   const packet={v:1,state:next,revision:++revision};
   await c.sendTextMessage(PREFIX+JSON.stringify(packet));
   if(g!==generation||c!==chatConnection||!host())return false;
   state=M.normalize(next);window.classroomMobileShare?.lessonChanged();render();say(state.kind==='closed'?'Sharing stopped.':'Shared with the classroom.');return true;
  }catch(e){if(g===generation)say('Could not share materials. Try again.');return false;}
  finally{if(g===generation){busy=false;sync();render();}}
 }
 function receive(m){
  if(!m||typeof m.message!=='string'||!m.message.startsWith(PREFIX))return false;
  // Never render control messages in chat, including malformed ones.
  if(!guest||!connected()||!roomHostId||m.userId!==roomHostId&&!sharePeers().some(p=>identityMatches(p,roomHostId)&&identityMatches(p,m.userId)))return true;
  try{
   const d=JSON.parse(m.message.slice(PREFIX.length)),t=Number(m.timeMs)||new Date(m.time).getTime()||0,id=String(m.id||'');
   if(d.v!==1||!M.valid(d.state)||!Number.isSafeInteger(d.revision)||d.revision<1||!t||t>Date.now()+60000||Date.now()-t>24*60*60*1000)return true;
   if(t<lastTime||t===lastTime&&(d.revision<revision||d.revision===revision&&id<=lastId))return true;
   lastTime=t;lastId=id;revision=d.revision;state=M.normalize(d.state);window.classroomMobileShare?.lessonChanged();render();
  }catch{}
  return true;
 }
 function reset(){++generation;wasConnected=false;busy=false;state=M.initial();revision=0;lastTime=0;lastId='';peersKey='';clearTimeout(replayTimer);el('lessonAI').checked=false;detachObserver();render();say('');}
 function manual(action){const next=M.apply(state,action);if(next)void publish(next);}
 el('lessonModule').onclick=()=>manual({action:'open_module',section:'vocab'});
 el('lessonPresentation').onclick=()=>manual({action:'show_presentation',slide:1});
 el('lessonPrev').onclick=()=>manual({action:'previous_page'});el('lessonNext').onclick=()=>manual({action:'next_page'});
 el('lessonClose').onclick=()=>manual({action:'close_materials'});
 el('lessonSection').onchange=()=>manual(state.kind==='slides'?{action:'go_to_slide',slide:Number(el('lessonSection').value)}:state.kind==='page'&&state.page==='happiness'?{action:'open_page_section',pageSection:el('lessonSection').value}:{action:'open_section',section:el('lessonSection').value});
 el('lessonAI').onchange=()=>{sync();say(el('lessonAI').checked?'AI teacher can navigate Jobs & Money and Happiness.':'You control the materials.');};
 el('lessonTakeover').onclick=()=>{el('lessonAI').checked=false;sync();say('You control the materials.');};
 const root=el('wlOtherMaterials');for(const p of M.pages){const b=document.createElement('button'),sub=document.createElement('span');b.type='button';b.className='wl-material-card';b.dataset.materialPage=p.id;b.textContent=p.title;sub.textContent=p.level;b.append(sub);b.onclick=()=>manual({action:'open_page',page:p.id});root.append(b);}
 el('wlMaterialSearch').oninput=()=>{const q=el('wlMaterialSearch').value.toLowerCase().trim();for(const b of [el('lessonModule'),el('lessonPresentation'),...root.querySelectorAll('button')])b.classList.toggle('hidden',!b.textContent.toLowerCase().includes(q));};
 el('wlOpenUrl').onclick=()=>{try{const u=new URL(el('wlMaterialUrl').value);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error();window.open(u.href,'_blank','noopener,noreferrer');}catch{say('Enter a valid http or https address.');}};
 el('wlOpenFile').onclick=()=>{const f=el('wlMaterialFile').files?.[0];if(!f){say('Choose a file first.');return;}const url=URL.createObjectURL(f);if(/^(application\/pdf|image\/|video\/|audio\/)/.test(f.type))window.open(url,'_blank','noopener,noreferrer');else{const a=document.createElement('a');a.href=url;a.download=f.name;a.click();say('Open the file in its application, then share your screen.');}setTimeout(()=>URL.revokeObjectURL(url),120000);};

 function visibleMaterial(){
  if(!host()||!el('wlMaterialConsent').checked||state.kind==='closed'||el('lessonStage').classList.contains('hidden')||el('room').classList.contains('remote-screen-open')||el('room').classList.contains('attachment-open'))return {};
  if(state.kind==='slides'){const s=M.slides[state.slide];return s?{materialConsent:true,visibleMaterial:[s.title,...s.lines].join('\n'),highlightedMaterial:''}:{};}
  try{
   const doc=frame.contentDocument,w=frame.contentWindow;if(!doc||w.location.origin!==location.origin)return {};
   const path=w.location.pathname;let root=null;
   // Restrict extraction to known course-reading and exercise roots, never account pages.
   if(state.kind==='module'&&path==='/jobs/a2/index.html'&&M.sections.some(x=>x.id===state.section))root=doc.getElementById('panel-'+state.section);
   else if(state.kind==='page'&&state.page==='happiness'&&['/happiness-c1/','/happiness-c1/index.html'].includes(path)&&M.happinessSections.some(x=>x.id===state.pageSection))root=doc.getElementById(state.pageSection);
   else if(state.kind==='page'&&state.page==='gender-roles'&&/^\/gender-roles-B2\/(?:index\.html)?$/.test(path))root=doc.querySelector('#panel-reading.active .reading,#panel-listening.active #watchStudyText');
   else if(state.kind==='page'&&state.page==='art-lab'&&/^\/webilang-art-lab\/(?:index\.html)?$/.test(path))root=doc.querySelector('.panel.active .article');
   else if(state.kind==='page'&&state.page==='video-games'&&['/','/index.html'].includes(path))root=doc.querySelector('#tab-reading.active .readingGrid');
   else if(state.kind==='page'&&state.page==='russian-transport'&&/^\/russian-unscripted\/(?:index\.html)?$/.test(path))root=doc.querySelector('article.story-section');
   else if(state.kind==='page'&&state.page==='russian-introductions'&&/^\/russian-03\/(?:index\.html)?$/.test(path))root=doc.querySelector('#tab-reading.active #readingChat');
   if(!root||!root.getClientRects().length)return {};
   const excluded=e=>!!e?.closest('input,textarea,select,button,[contenteditable],script,style,video,audio,iframe,canvas,[hidden],[aria-hidden=true],.hidden,.wl-follow-overlay,[id*="stock" i],[class*="stock" i],[id*="feedback" i],[class*="feedback" i],[id*="transcript" i],[class*="transcript" i],[id*="result" i],[class*="result" i],[id*="answer" i],[class*="answer" i],[id*="evaluation" i],[class*="evaluation" i],[id*="student" i]');
   const walker=doc.createTreeWalker(root,4);let n,parts=[],len=0;
   while((n=walker.nextNode())&&len<6200){const e=n.parentElement,t=n.nodeValue.trim();if(!t||excluded(e))continue;const r=doc.createRange();r.selectNodeContents(n);const boxes=[...r.getClientRects()];if(!boxes.some(b=>b.bottom>0&&b.top<w.innerHeight&&b.right>0&&b.left<w.innerWidth))continue;if(w.getComputedStyle(e).visibility==='hidden')continue;parts.push(t);len+=t.length+1;}
   let highlighted='';const sel=w.getSelection();if(sel&&!sel.isCollapsed&&sel.rangeCount===1){const r=sel.getRangeAt(0),start=r.startContainer.parentElement,end=r.endContainer.parentElement;if(root.contains(start)&&root.contains(end)&&!excluded(start)&&!excluded(end)){let safe=true;const scan=doc.createTreeWalker(root,4);let node;while((node=scan.nextNode())){if(excluded(node.parentElement)&&r.intersectsNode(node)){safe=false;break;}}if(safe&&[...r.getClientRects()].some(b=>b.bottom>0&&b.top<w.innerHeight))highlighted=sel.toString().trim().slice(0,1600);}}
   const visibleMaterial=parts.join(' ').slice(0,6500);el('wlMaterialAwareness').textContent=visibleMaterial?'AI can read the current visible lesson text.':'No readable course text in this view.';
   return {materialConsent:true,visibleMaterial,highlightedMaterial:highlighted};
  }catch{return {};}
 }

 window.classroomMaterials={sync,reset,receive,openRequested:async id=>{if(!host())return false;const a=id==='jobs'?{action:'open_module',section:'vocab'}:M.pages.some(p=>p.id===id)?{action:'open_page',page:id}:null;const next=a&&M.apply(state,a);return !!next&&await publish(next);},viewState:()=>M.normalize(state),currentTopic:()=>state.kind==='page'?M.pages.find(p=>p.id===state.page).title:state.kind==='module'||state.kind==='slides'?'Jobs & Money':'',aiContext:()=>({allowMaterials:host()&&el('lessonAI').checked&&(state.kind!=='page'||state.page==='happiness'),materialState:{...state},discussionPrompt:currentPrompt(),...visibleMaterial()}),executeAI:async a=>{if(!host()||!el('lessonAI').checked||busy||(state.kind==='page'&&state.page!=='happiness'))return false;const next=M.apply(state,a);return !!next&&await publish(next);}};
})();
