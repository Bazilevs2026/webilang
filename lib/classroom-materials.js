/* Approved public learning material only. No student work, accounts or personal stocks. */
(function(root){
 const sections=[
 {id:'story',title:'Story',content:"Baz's first business. Omsk, 1989. Baz is 16. He wants to earn money, help his family and be financially independent. Warm-up: What do you think Baz's business idea is? Students study 12 expressions and retell his story."},
 {id:'reading',title:'Reading',content:"Real job or fake job? Six teenagers have unusual jobs. Some stories are real. Some are fake. Read carefully and look for clues. Warm-up: What unusual jobs do you know? What can make a job story sound real: the task, the pay, or the place?"},
 {id:'vocab',title:'Vocabulary',content:"Words that make jobs work: earn, get paid, client, business, skills, experience, training, employer, challenge. Examples: Baz earned enough money to buy a video recorder. Finding new clients was difficult. You need good communication skills for many jobs. First flip the cards, then retrieve the words from memory, then use them in speaking."},
 {id:'grammar',title:'Grammar',content:"Past Simple: earn → earned, start → started, exchange → exchanged; pay → paid, have → had, sell → sold, let → let. After did/didn't use the base form: Did she get paid? She didn't leave school. Choose or type forms and pronounce them."},
 {id:'watching',title:'Watching',content:"Teen entrepreneur: Bree. Bree loves baking. Watch how a hobby becomes a real business. Warm-up: Can a teenager run a real business? What is harder: making a product or finding customers? Six comprehension questions, collocations and speaking reflections. Do not claim to have watched the video."},
 {id:'roleplays',title:'Roleplays',content:"Apply for a Job / Hire an Employee. Available jobs include NASA Curiosity Driver, Professional Criminal (ethical security tester), Island Caretaker and Ice Cream Taster. Use skills, experience and interview questions; invite the learner to improvise."},
 {id:'opinion',title:'Speaking',content:"Speaking practice with unusual jobs and opinions. Invite a learner to choose a job, explain what it involves and give reasons for wanting or not wanting it. The upgraded module provides a speaking roulette; its current random prompt is not shared with the AI."},
 {id:'writing',title:'Writing',content:"Apply for a job. Write 80–100 words. Choices: video-game tester, travel content creator, Formula 1 driver or another realistic job. Explain the work, your skills, why you want the job and why an employer should choose you."},
 {id:'career',title:'Game',content:"Career Ladder Games. Ask branching yes/no questions and guess the hidden profession. Challenge mode gives five minutes per persona. Do not claim to see a hidden profession or game state."}
 ];
 const slides=[
 {title:'Jobs & Money · A2',kicker:'Warm-up',lines:['What unusual jobs do you know?','Can a teenager run a real business?','What skills do you need to do a job well?']},
 {title:'Words that make jobs work',kicker:'Vocabulary',lines:['earn · get paid · client','business · skills · experience','training · employer · challenge','Use one expression in your own sentence.']},
 {title:'Past Simple',kicker:'Grammar',lines:['earn → earned · start → started','pay → paid · have → had · sell → sold','Did she get paid?','She didn’t leave school.','Make your own question with did.']},
 {title:'Apply for a job',kicker:'Speaking',lines:['NASA Curiosity Driver · Island Caretaker','Ice Cream Taster · ethical security tester','What skills and experience do you have?','Why should the employer choose you?']}
 ];
 const pages=[{"id":"video-games","title":"Video Games","level":"A2 · English","path":"/"},{"id":"gender-roles","title":"Gender Roles","level":"B2 · English","path":"/gender-roles-B2/"},{"id":"art-lab","title":"Art Lab","level":"A2–B1 · English","path":"/webilang-art-lab/"},{"id":"happiness","title":"Happiness","level":"C1 · English","path":"/happiness-c1/"},{"id":"russian-transport","title":"Russian Unscripted · Transportation","level":"A2–B1 · Russian","path":"/russian-unscripted/"},{"id":"russian-introductions","title":"Russian · Introductions","level":"Russian","path":"/russian-03/"}];
 const initial=()=>({kind:'closed',section:'vocab',slide:0});
 function valid(s){return !!s&&['closed','module','slides','page'].includes(s.kind)&&(s.kind!=='page'||pages.some(p=>p.id===s.page))&&sections.some(x=>x.id===s.section)&&Number.isInteger(s.slide)&&s.slide>=0&&s.slide<slides.length;}
 function normalize(s){return valid(s)?{kind:s.kind,section:s.section,slide:s.slide,...(s.kind==='page'?{page:s.page}:{})}:initial();}
 function apply(s,a){
  s=normalize(s);if(!a||typeof a.action!=='string')return null;
  switch(a.action){
   case 'none':return s;
   case 'open_page':return pages.some(p=>p.id===a.page)?{...s,kind:'page',page:a.page}:null;
   case 'open_module':return {...s,kind:'module',section:sections.some(x=>x.id===a.section)?a.section:'vocab'};
   case 'open_section':return sections.some(x=>x.id===a.section)?{...s,kind:'module',section:a.section}:null;
   case 'show_presentation':return {...s,kind:'slides',slide:Number.isInteger(a.slide)&&a.slide>=1&&a.slide<=slides.length?a.slide-1:0};
   case 'next_page':case 'previous_page':{
    const step=a.action==='next_page'?1:-1;
    if(s.kind==='slides')return {...s,slide:Math.max(0,Math.min(slides.length-1,s.slide+step))};
    if(s.kind==='module'){const i=sections.findIndex(x=>x.id===s.section);return {...s,section:sections[Math.max(0,Math.min(sections.length-1,i+step))].id};}return null;}
   case 'go_to_slide':return Number.isInteger(a.slide)&&a.slide>=1&&a.slide<=slides.length?{...s,kind:'slides',slide:a.slide-1}:null;
   case 'close_materials':return {...s,kind:'closed'};
   default:return null;
  }
 }
 function context(s){s=normalize(s);if(s.kind==='module'){const x=sections.find(x=>x.id===s.section);return 'Jobs & Money A2 / '+x.title+': '+x.content;}if(s.kind==='slides'){const x=slides[s.slide];return 'Jobs & Money A2 presentation, slide '+(s.slide+1)+': '+x.title+'. '+x.lines.join(' ');}if(s.kind==='page')return pages.find(p=>p.id===s.page).title+' is open. Its content and navigation are not available to the AI yet.';return 'No shared material is open.';}
 const api={sections,slides,pages,initial,valid,normalize,apply,context};
 if(typeof module!=='undefined')module.exports=api;else root.WebilangLessonMaterials=api;
})(typeof window!=='undefined'?window:null);
