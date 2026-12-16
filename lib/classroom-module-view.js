/* Allowlisted classroom navigation for embedded public course modules.
 * Never synchronize inputs, student stocks, quiz answers or arbitrary clicks. */
(function(root){
 'use strict';
 const configs={
  'art-value':{path:'/webilang-art-value/',tabs:['av1','av2','av3','av4','av5','av6'],titles:['Price','Banana','Merit','Vocabulary','Collector','Reflection'],root:id=>'#'+id+'.active',active:'.panel.active',button:id=>'#nav button[aria-controls="'+id+'"]'},
  'art-lab':{path:'/webilang-art-lab/',tabs:['p0','p1','p2','p3','p10','p4','p5','p6','p7'],titles:['Story','Watching','Reading','Vocabulary','Grammar','Roleplays','Speaking','Writing','Game'],root:id=>'#'+id+'.active',active:'.panel.active',button:id=>'#nav button[aria-controls="'+id+'"]',hero:'.hero'},
  'video-games':{path:'/',tabs:['story','reading','watching','roleplay','vocab','grammar','speaking','writing','game'],root:id=>'#tab-'+id+'.active',active:'.wlPane.active',button:id=>'.wlTab[data-tab="'+id+'"]',prefix:'tab-'},
  'gender-roles':{path:'/gender-roles-B2/',tabs:['story','reading','grammar','roleplays','listening','writing','speaking','game'],root:id=>'#panel-'+id+'.active',active:'.panel.active',button:id=>'.tab[data-tab="'+id+'"]',prefix:'panel-'},
  'russian-introductions':{path:'/russian-03/',tabs:['story','reading','vocab','watching','grammar','roulette','speaking','writing','game'],root:id=>'#tab-'+id+'.active',active:'.panel.active',button:id=>'.tab[data-tab="'+id+'"]',prefix:'tab-'},
  'russian-transport':{path:'/russian-unscripted/',tabs:['0','1','2','3','4','5','6','9'],titles:['Картинки','Лексика','Чтение','Грамматика','Ролевые игры','Говорение','Письмо','Игра'],root:()=> '#app',active:'#tabs button.active',button:id=>'#tabs button:nth-child('+(Number(id)+1)+')',indexed:true},
  'happiness':{path:'/happiness-c1/',tabs:['read','comprehension','lexical','critical','language','speaking','writing','dictation'],root:id=>'#'+id+'.active',active:'.panel.active',button:id=>'.nav button[data-go="'+id+'"]'},
  'jobs':{path:'/jobs/a2/',tabs:['story','reading','vocab','grammar','watching','roleplays','opinion','writing','career'],root:id=>'#panel-'+id+'.active',active:'.panel.active',button:id=>'button[data-tab="'+id+'"]',prefix:'panel-'}
 };
 const blocked='input,textarea,select,button,[contenteditable],script,style,video,audio,iframe,canvas,[hidden],[aria-hidden=true],.hidden,.hide,#wl-follow-overlay,[role=dialog],[id*="stock" i],[class*="stock" i],[id*="feedback" i],[class*="feedback" i],[id*="transcript" i],[class*="transcript" i],[id*="result" i],[class*="result" i],[id*="answer" i],[class*="answer" i],[id*="evaluation" i],[class*="evaluation" i],[id*="student" i],[id*="chat" i],[class*="chat" i],[id*="record" i],[class*="record" i],[id*="response" i],[class*="response" i],[id*="selectedword" i],[class*="selectedword" i]';
 function config(state,path){const c=configs[state?.kind==='module'?'jobs':state?.kind==='page'?state.page:''];return c&&typeof path==='string'&&(path===c.path||path===c.path+'index.html'||(c.path!=='/'&&path===c.path.slice(0,-1)))?c:null;}
 function view(doc,state){
  try{const c=config(state,doc.defaultView.location.pathname);if(!c)return null;
   const node=doc.querySelector(c.active);if(!node)return null;
   const id=c.indexed?String([...doc.querySelectorAll('#tabs button')].indexOf(node)):c.dataset?node.dataset[c.dataset]:c.prefix?(node.id.startsWith(c.prefix)?node.id.slice(c.prefix.length):''):node.id;
   if(!c.tabs.includes(id))return {privateView:true};
   const body=doc.querySelector(c.root(id));if(!body)return null;const i=c.tabs.indexOf(id);
   const name=c.titles?.[i]||id.replace(/-/g,' ');
   return {id,name,roots:[body,...(c.hero?[doc.querySelector(c.hero)].filter(Boolean):[])],config:c};
  }catch{return null;}
 }
 function switchTo(doc,state,id){const c=config(state,doc.defaultView.location.pathname);if(!c||!c.tabs.includes(id))return false;const v=view(doc,state);if(v?.id===id)return true;const b=doc.querySelector(c.button(id));if(!b)return false;b.click();return view(doc,state)?.id===id;}
 function allowed(node,v){const e=node?.nodeType===1?node:node?.parentElement;if(!e||!v||v.privateView||!v.roots.some(r=>r.contains(e)))return false;
  // Public roulette prompt is nested in an unfortunately named answer-area wrapper.
  // Permit ONLY the explicit course-authored heading and question; all other answer content stays blocked.
  const publicPrompt=v.config===configs['art-lab']&&v.id==='p5'&&e.closest('#spinPrompt,#wheelTopic,#spinIndex');
  if(publicPrompt){for(let p=e;p;p=p.parentElement){if(p.matches(blocked)&&!p.matches('.roulette-answer-area'))return false;}return true;}
  return !e.closest(blocked);
 }
 function activePrompt(doc,v){if(!v||v.privateView)return null;const isArt=v.config===configs['art-lab']&&v.id==='p5',isHappy=v.config===configs.happiness&&v.id==='speaking';if(!isArt&&!isHappy)return null;const q=doc.getElementById(isArt?'spinPrompt':'prompt'),title=isArt?doc.getElementById('wheelTopic'):null,index=isArt?doc.getElementById('spinIndex'):null;
  if(!q||!allowed(q,v)||!q.getClientRects().length||doc.defaultView.getComputedStyle(q).visibility==='hidden'||doc.defaultView.getComputedStyle(q).display==='none')return null;
  if(isArt&&!/^[1-8]$/.test(index?.textContent.trim()||''))return null;
  const question=q.textContent.trim().slice(0,1600);return question?{question,title:title&&allowed(title,v)?title.textContent.trim().slice(0,100):''}:null;
 }
 const api={configs,view,switchTo,allowed,activePrompt,blocked};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.WebilangModuleView=api;
})(typeof window!=='undefined'?window:null);
