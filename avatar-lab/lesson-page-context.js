// Read only the current, visible Webilang lesson. No screenshots, hidden answer keys, or account fields.
const modules={
 '/':['Video Games','A2','English'],
 '/ai/':['AI: Opportunities & Risks','C1','English'],
 '/happiness-c1/':['Happiness','C1','English'],
 '/gender-roles-B2/':['Gender Roles','B2','English'],
 '/jobs/a2/':['Jobs & Money','A2','English'],
 '/webilang-art-lab/':['Art Lab','A2-B1','English'],
 '/webilang-art-value/':['What makes art valuable?','B2','English'],
 '/russian-03/':['Russian Unit 3','A1','Russian'],
 '/russian-unscripted/':['Russian Unscripted','A2-B1','Russian'],
 '/ege/':['EGE preparation','B2','English']
};
export function lessonInfo(path){const key=String(path||'/').replace(/index\.html$/,'').replace(/\/?$/,'/');const v=modules[key];return v?{module:v[0],level:v[1],language:v[2]}:null;}
const compact=(v,n)=>String(v||'').replace(/\s+/g,' ').trim().slice(0,n);
export function observeLessonPage(onChange){
 let p,d,info;try{p=window.parent;if(p===window||p.location.origin!==location.origin)return null;d=p.document;info=lessonInfo(p.location.pathname);if(!info)return null;}catch{return null;}
 const ignored='iframe,script,style,template,nav,[role=tablist],header,footer,[hidden],[aria-hidden=true],#wlKostyaPanel,#wlKostyaFab,#gender-kostya-window,#gender-kostya-fab,#kostya,#kostyaPane,[id*=artlabAvatar],[class*=artlab-avatar],#wl-universal-kostya,[data-kostya-helper],.jcoach,.jfloat,input[type=password],input[type=email],input[type=tel]';
 const excluded=e=>!e||!!e.closest?.(ignored);
 const rendered=e=>{if(excluded(e)||!e.getClientRects?.().length)return false;const st=p.getComputedStyle(e);return st.visibility!=='hidden'&&st.display!=='none';};
 const visible=e=>{if(!rendered(e))return false;const r=e.getBoundingClientRect();return r.bottom>0&&r.top<p.innerHeight&&r.right>0&&r.left<p.innerWidth;};
 const txt=(e,n)=>compact(e?.innerText??'',n);
 let last=null,lastKey='',timer=0,lastTarget=null,lastPanel=null;
 function snapshot(){
  const tabs=[...d.querySelectorAll('nav button[aria-selected=true], [role=tab][aria-selected=true], nav button.active, nav .active, .wlTab.active,.tab.active')].filter(e=>e.getClientRects().length);
  const tab=tabs[0],id=tab?.getAttribute('aria-controls')||tab?.dataset.tab;
  const panel=(id&&d.getElementById(id))||[...d.querySelectorAll('.panel.active,.tab-panel.active,.tab-content.active,[role=tabpanel]:not([hidden]),section.active')].find(rendered)||d.querySelector('main')||d.body;
  if(panel!==lastPanel){lastTarget=null;lastPanel=panel;}
  const headings=[...panel.querySelectorAll('h1,h2,h3,h4')].filter(rendered).filter(visible).slice(0,5).map(e=>txt(e,140));
  const section=txt(tab,100)||headings[0]||info.module;
  const selection=p.getSelection?.();const selected=selection&&!selection.isCollapsed&&panel.contains(selection.anchorNode)&&!excluded(selection.anchorNode?.parentElement)?compact(selection.toString(),350):'';
  const focus=d.activeElement;const target=(!excluded(focus)&&panel.contains(focus)&&visible(focus)&&focus!==d.body)?focus:lastTarget&&panel.contains(lastTarget)&&visible(lastTarget)?lastTarget:null;
  const task=target?.closest('.qbox,.quiz-item,.question,.task,.exercise,.grammar-row,.gap-row,.speaking-card,.stock-six-task,.card,.mini,article,li,p')||target;
  const activeTask=task&&visible(task)?txt(task,500):'';
  const visibleText=[...panel.querySelectorAll('h1,h2,h3,h4,p,li,blockquote,label,.question,.prompt,.qstem,.selected-line,#selectedLine,figcaption')].filter(visible).map(e=>txt(e,240)).filter(Boolean);
  const passage=compact([...new Set(visibleText)].slice(0,12).join(' | '),1200);
  const fields=[...panel.querySelectorAll('textarea,input[type=text],input:not([type]),select')].filter(visible).filter(e=>!/(email|password|token|phone|search|name|login|auth)/i.test([e.id,e.name,e.placeholder,e.getAttribute('aria-label')].join(' '))).filter(e=>e.value&&e.value.length<=500).slice(0,3).map(e=>({field:compact(e.labels?.[0]?.innerText||e.getAttribute('aria-label')||e.placeholder||e.id||'exercise answer',90),value:compact(e.value,300)}));
  return {...info,title:compact(d.title,160),url:p.location.origin+p.location.pathname,section:compact(section,100),headings,selectedText:selected,activeTask,visibleText:passage,studentInputs:fields};
 }
 function refresh(){clearTimeout(timer);try{const next=snapshot(),key=JSON.stringify(next);if(key!==lastKey){last=next;lastKey=key;onChange(next);}return last;}catch{return last;}}
 function schedule(){clearTimeout(timer);timer=setTimeout(refresh,450);}
 function interact(e){if(!excluded(e.target)&&e.target!==d.body&&!e.target.closest?.('nav,[role=tablist]'))lastTarget=e.target;schedule();}
 d.addEventListener('click',interact,true);d.addEventListener('input',interact,true);d.addEventListener('focusin',interact,true);d.addEventListener('selectionchange',schedule);p.addEventListener('scroll',schedule,{passive:true,capture:true});p.addEventListener('hashchange',schedule);
 let poll=setInterval(()=>{try{const f=window.frameElement;if(f?.getClientRects().length&&f.getBoundingClientRect().width>10)refresh();}catch{}},2200);
 const dispose=()=>{clearInterval(poll);clearTimeout(timer);d.removeEventListener('click',interact,true);d.removeEventListener('input',interact,true);d.removeEventListener('focusin',interact,true);d.removeEventListener('selectionchange',schedule);p.removeEventListener('scroll',schedule,true);p.removeEventListener('hashchange',schedule);};
 window.addEventListener('pagehide',dispose,{once:true});refresh();return {refresh,dispose};
}
