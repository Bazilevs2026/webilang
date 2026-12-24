/* Sports A2 — uses the shared Webilang transcribe/feedback APIs and the existing per-user learning-entry schema. */
const MODULE='Sports (Snowboarding) A2', SOURCE='webilang-ai-stock-v1', GUEST='webilang-sports-snowboarding-a2-stock-v1';
const $=id=>document.getElementById(id);
const text=(parent,tag,v='',cls='')=>{const el=document.createElement(tag);el.textContent=String(v??'');if(cls)el.className=cls;parent.append(el);return el};
const button=(parent,label,fn,cls='btn')=>{const el=text(parent,'button',label,cls);el.type='button';el.addEventListener('click',fn);return el};
const clean=s=>String(s??'').trim().replace(/\s+/g,' ');
const norm=s=>clean(s).toLowerCase().replace(/[.!?;,:]+$/,'');
const base64=blob=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]||'');reader.onerror=()=>reject(Error('Could not read the recording.'));reader.readAsDataURL(blob)});
async function post(url,body){const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(45000)});let j;try{j=await r.json()}catch{throw Error('Webilang AI is temporarily unavailable.')}if(!r.ok)throw Error(j.error||'Request failed.');return j;}
const states=new Set();
let dbPromise;
async function getDB(){
 if(!dbPromise)dbPromise=Promise.all([import('https://esm.sh/@supabase/supabase-js@2'),import('/student-memory/config.js')]).then(([{createClient},cfg])=>createClient(cfg.SUPABASE_URL,cfg.SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}})).catch(e=>{dbPromise=null;throw Error('Account connection unavailable. Please try again.')});
 return dbPromise;
}
async function account(){
 const db=await getDB();const {data,error}=await db.auth.getSession();if(error)throw error;
 if(!data.session)return {db,user:null};
 const result=await db.auth.getUser();if(result.error||!result.data?.user)throw Error('Please reconnect your Webilang account.');
 return {db,user:result.data.user};
}
function guestRows(){try{const a=JSON.parse(localStorage.getItem(GUEST)||'[]');return Array.isArray(a)?a.filter(x=>x?.content?.item&&['words','grammar'].includes(x.content.type)):[]}catch{return []}}
const storeGuest=rows=>localStorage.setItem(GUEST,JSON.stringify(rows.slice(0,400)));
function stockLabel(row){return row.content?.type==='words'?row.content.item.word:row.content.item.pattern}
async function rowsFor({db,user}){
 if(!user)return guestRows();
 const {data,error}=await db.from('student_learning_entries').select('id,user_id,module,content,created_at').eq('user_id',user.id).eq('module',MODULE).eq('kind','memory_note').contains('content',{source:SOURCE}).order('created_at',{ascending:false}).limit(500);
 if(error)throw error;
 return (data||[]).filter(r=>r.user_id===user.id&&r.module===MODULE&&['words','grammar'].includes(r.content?.type)&&r.content?.item);
}
let saveQueue=Promise.resolve();
function saveStock(kind,target,extra={}){
 const run=saveQueue.then(async()=>{
  target=clean(target).slice(0,180);if(!target)throw Error('Enter or select a word or grammar pattern.');
  const ctx=await account(), rows=await rowsFor(ctx);
  if(rows.some(r=>r.content.type===kind&&norm(stockLabel(r))===norm(target)))return 'Already in your Stock.';
  const item=kind==='words'?{word:target,source:extra.source||MODULE,example:extra.example||''}:{pattern:target,rule:extra.reason||'',original:extra.original||'',corrected:extra.correction||target,source:extra.source||MODULE};
  const content={source:SOURCE,version:1,type:kind,item,text:target};
  if(ctx.user){
   const current=await account();if(current.user?.id!==ctx.user.id)throw Error('Account changed. Try again.');
   const {error}=await ctx.db.from('student_learning_entries').insert({user_id:ctx.user.id,kind:'memory_note',module:MODULE,content});if(error)throw error;
   return 'Saved to your Webilang account.';
  }
  storeGuest([{id:crypto.randomUUID(),content},...rows]);return 'Saved on this device. Sign in for account Stock.';
 });
 saveQueue=run.catch(()=>{});return run;
}
async function removeStock(row,ctx){
 const current=await account();if(current.user?.id!==ctx.user?.id)throw Error('Account changed. Reopen Stock.');
 if(ctx.user){const {error}=await ctx.db.from('student_learning_entries').delete().eq('id',row.id).eq('user_id',ctx.user.id).eq('module',MODULE).eq('kind','memory_note').contains('content',{source:SOURCE});if(error)throw error;}
 else storeGuest(guestRows().filter(r=>r.id!==row.id));
}
function saveTarget(parent,type,item,task){
 const row=text(parent,'div','','snow-save-row');
 const detail=(item.original&&item.correction&&item.original!==item.correction?item.original+' → '+item.correction+' · ':'')+item.target+(item.reason?' — '+item.reason:'');
 text(row,'span',detail);
 const b=button(row,type==='words'?'+ Word Stock':'+ Grammar Stock',async()=>{
  b.disabled=true;try{const result=await saveStock(type,item.target,{...item,source:task});status.textContent=result;b.textContent='Saved';}catch(e){status.textContent=e.message;b.disabled=false}
 },'btn secondary');
 const status=text(row,'small','','snow-status');
}
function feedbackText(data){return ['Communication: '+data.communication,'Vocabulary: '+data.vocabulary,'Grammar: '+data.grammar,'Next step: '+data.nextStep].join('\n')}
function paintFeedback(root,data,task){
 root.replaceChildren();
 for(const [label,key,kind] of [['Communication','communication',''],['Vocabulary','vocabulary','words'],['Grammar','grammar','grammar']]){
  const sec=text(root,'section');sec.dataset.type=kind;text(sec,'strong',label);text(sec,'p',data[key]||'No assessment returned.');
  for(const item of (data[kind==='words'?'vocabularyItems':'grammarItems']||[])){if(kind)saveTarget(sec,kind,item,task);}
 }
 if(data.nextStep)text(root,'p','Next step: '+data.nextStep);
}
function feedbackWidget(host,{task,audio=null,transcript=null,draft=null,written=false,reference='',record=false,limit=60}={}){
 const root=text(host,'div','','snow-assessment');
 text(root,'h3',written?'AI writing feedback':'AI feedback · Vocabulary & Grammar');
 const currentTask=()=>typeof task==='function'?task():task;
 let newAudio=null,rec=null,stream=null,clock=null,recording=false,opening=false,cancelled=false,busy=false,revision=0,lastUrl='',lastFeedback=null;
 if(record){
  const controls=text(root,'div','','actions');
  const start=button(controls,'● Record answer',async()=>{
   if(opening||recording||busy||activeCapture)return;
   opening=true;activeCapture=state;refresh();const ticket=++revision;cancelled=false;
   try{
    stream=await navigator.mediaDevices.getUserMedia({audio:true});
    if(ticket!==revision||cancelled){stream.getTracks().forEach(t=>t.stop());stream=null;return;}
    const bits=[];rec=new MediaRecorder(stream,{audioBitsPerSecond:64000});rec.ondataavailable=e=>{if(e.data.size)bits.push(e.data)};
    rec.onstop=()=>{clearTimeout(clock);stream?.getTracks().forEach(t=>t.stop());stream=null;recording=false;activeCapture=null;refresh();if(ticket!==revision||cancelled)return;
     const blob=new Blob(bits,{type:rec.mimeType||bits[0]?.type||'audio/webm'});
     if(!blob.size){status.textContent='No audio recorded. Try again.';return;}
     if(lastUrl)URL.revokeObjectURL(lastUrl);lastUrl=URL.createObjectURL(blob);newAudio.src=lastUrl;status.textContent='Recording ready. Listen, transcribe and review.';
    };
    newAudio.removeAttribute('src');area.value='';lastFeedback=null;out.replaceChildren();saveReport.hidden=true;rec.start();recording=true;clock=setTimeout(()=>{if(rec?.state==='recording')rec.stop()},limit*1000);status.textContent='Recording… (up to '+limit+' seconds)';
   }catch(e){stream?.getTracks().forEach(t=>t.stop());stream=null;activeCapture=null;status.textContent='Microphone unavailable. You can type your answer instead.';}
   finally{opening=false;refresh();}
  });
  const stop=button(controls,'■ Stop',()=>{if(rec?.state==='recording')rec.stop()},'btn secondary');stop.disabled=true;
  newAudio=text(root,'audio');newAudio.controls=true;audio=newAudio;
  function refresh(){start.disabled=opening||recording||busy;stop.disabled=!recording;check.disabled=recording||opening||busy;transcribeButton.disabled=recording||opening||busy}
  root._refresh=refresh;
 }
 const status=text(root,'p','','snow-status');status.setAttribute('role','status');
 let area=draft;
 if(!written){
  const details=text(root,'details');text(details,'summary','Review or enter your answer transcript');
  area=text(details,'textarea');area.rows=3;area.placeholder='Transcribe a recording, or type the words you actually said.';area.setAttribute('aria-label','Review answer transcript');root._details=details;
 }
 if(!area)throw Error('Missing answer field');
 const controls=text(root,'div','','actions');
 const transcribeButton=written?null:button(controls,'Transcribe recording',async()=>{
  if(busy||recording)return;
  busy=true;const ticket=++revision;root._refresh?.();transcribeButton.disabled=true;check.disabled=true;status.textContent='Transcribing your recording…';
  try{
   const url=audio?.getAttribute('src');if(!url||!url.startsWith('blob:'))throw Error('Record an answer first.');
   const blob=await (await fetch(url)).blob();if(!blob.size||blob.size>2800000)throw Error('Recording is empty or too long. Record a shorter answer.');
   const data=await post('/api/transcribe',{audio:await base64(blob),mime:blob.type||'audio/webm'});
   if(ticket!==revision)return;
   if(!clean(data.text))throw Error('No clear speech detected. Record again or type your answer.');
   area.value=String(data.text).trim();root._details.open=true;status.textContent='Review the transcript, then select Get AI feedback.';out.replaceChildren();lastFeedback=null;saveReport.hidden=true;
  }catch(e){if(ticket===revision)status.textContent=e.message}
  finally{if(ticket===revision){busy=false;transcribeButton.disabled=false;check.disabled=false;root._refresh?.()}}
 },'btn secondary');
 const check=button(controls,'Get AI feedback',async()=>{
  if(busy||opening||recording)return;
  // Browser speech recognition is optional. Only assess an actual reviewed answer.
  if(!written&&!clean(area.value)){
   const recognized=clean(transcript?.textContent);
   if(recognized&&!/^(Your recognized speech|Listening|Speak now|No speech|Press Start)/i.test(recognized)){
    area.value=recognized;root._details.open=true;status.textContent='Review the recognized transcript first, then select Get AI feedback again.';return;
   }
   status.textContent='Transcribe a recording or type your answer first.';root._details.open=true;return;
  }
  const answer=clean(area.value);if(answer.split(/\s+/).length<5){status.textContent='Please give a complete answer of at least five words.';return;}
  if(answer.length>7000){status.textContent='Please shorten the answer to 7,000 characters.';return;}
  const ticket=++revision,beforeTask=currentTask();busy=true;check.disabled=true;if(transcribeButton)transcribeButton.disabled=true;root._refresh?.();lastFeedback=null;out.replaceChildren();status.textContent='Checking your language…';
  try{
   const data=await post('/api/feedback',{mode:'snow_sports_feedback',answer,task:beforeTask,answerMode:written?'writing':'speaking',reference:typeof reference==='function'?reference():reference});
   if(ticket!==revision||currentTask()!==beforeTask||clean(area.value)!==answer){status.textContent='Your answer changed. Check the current version.';return;}
   if(!data.communication||!data.vocabulary||!data.grammar)throw Error('AI did not return complete feedback. Try again.');
   paintFeedback(out,data,beforeTask);lastFeedback=data;saveReport.hidden=false;saveReport.disabled=false;saveReport.textContent='Save feedback to account';status.textContent='Feedback ready. Choose learning targets to save.';
  }catch(e){if(ticket===revision)status.textContent=e.message;}
  finally{if(ticket===revision){busy=false;check.disabled=false;if(transcribeButton)transcribeButton.disabled=false;root._refresh?.()}}
 });
 const out=text(root,'div','','snow-result');out.setAttribute('aria-live','polite');
 const saveReport=button(root,'Save feedback to account',async()=>{
   if(!lastFeedback){status.textContent='Get AI feedback first.';return;}
   saveReport.disabled=true;const snapshot=lastFeedback,reportTask=currentTask();try{
    const ctx=await account();if(!ctx.user)throw Error('Sign in to save feedback to your Webilang learning record.');
    const current=await account();if(current.user?.id!==ctx.user.id)throw Error('Account changed. Try again.');
    const {error}=await ctx.db.from('student_learning_entries').insert({user_id:ctx.user.id,kind:'memory_note',module:MODULE,content:{source:'webilang-sports-feedback-v1',type:'module-feedback',text:feedbackText(snapshot),task:reportTask}});if(error)throw error;
    status.textContent='Feedback saved to your private learning record.';saveReport.textContent='Feedback saved';
   }catch(e){status.textContent=e.message;saveReport.disabled=false}
 },'btn secondary');saveReport.hidden=true;
 const teacher=text(root,'details');text(teacher,'summary','Teacher review / share');const note=text(teacher,'textarea');note.rows=2;note.placeholder='Teacher or partner: add a review note (session only).';note.setAttribute('aria-label','Teacher review note');
 button(teacher,'Copy answer and feedback',async()=>{
  try{const answer=clean(area.value);if(!answer)throw Error('Add your answer or transcript first.');await navigator.clipboard.writeText(currentTask()+'\n\nAnswer: '+answer+(lastFeedback?'\n\nAI feedback:\n'+feedbackText(lastFeedback):'')+(note.value.trim()?'\n\nTeacher notes: '+note.value:''));status.textContent='Copied. You can share it with your teacher.';}catch(e){status.textContent='Could not copy: '+e.message;}
 },'btn secondary');
 const state={root,reset(){++revision;cancelled=true;busy=false;opening=false;clearTimeout(clock);if(rec?.state==='recording')rec.stop();stream?.getTracks().forEach(t=>t.stop());stream=null;recording=false;if(activeCapture===state)activeCapture=null;if(lastUrl)URL.revokeObjectURL(lastUrl);lastUrl='';if(newAudio)newAudio.removeAttribute('src');if(!written)area.value='';note.value='';status.textContent='';out.replaceChildren();lastFeedback=null;saveReport.hidden=true;check.disabled=false;if(transcribeButton)transcribeButton.disabled=false;root._refresh?.()},stop(){if(recording&&rec?.state==='recording')rec.stop();}};
 states.add(state);
 area.addEventListener('input',()=>{if(busy)return;out.replaceChildren();lastFeedback=null;saveReport.hidden=true;status.textContent='';});
 
 if(audio&&!record)new MutationObserver(()=>{state.reset();}).observe(audio,{attributes:true,attributeFilter:['src']});
 return state;
}
let activeCapture=null;
function attach(id,task,transcriptId,reference=''){
 const a=$(id);if(!a)return;feedbackWidget(a.parentElement,{task,audio:a,transcript:transcriptId?$(transcriptId):null,reference});
}
attach('playback','Retell the Mark McMorris comeback story in 45–60 seconds using at least four target phrases.',null,'Mark went to the backcountry with friends, jumped in thick fog, hit a tree, suffered serious injuries, recovered, trained and returned to win bronze at the Olympics.');
attach('concretePicAudio','Describe the mountain biking crash and comeback pictures in one minute using at least four Crash & Comeback expressions.','concretePicTranscript');
attach('abstractPicAudio','Describe the winter sports training scene in one minute using at least four Training & Performance expressions.','abstractPicTranscript');
attach('pastStoryAudio','Tell Jake Burton’s story in 45 seconds. Use at least four Past Simple verbs.','pastStoryTranscript');
attach('athleteGrammarAudio','Tell your own sports experience. Use had to and was/were (not) allowed to.','athleteGrammarTranscript');
attach('rouletteAudio',()=> 'Speaking roulette: '+($('rouletteQuestion')?.textContent||'Develop a sports opinion with a reason and example.'),'rouletteTranscript');
function discussion(id,reference){
 const card=$(id);if(!card)return;const list=card.querySelector('.activity'),items=[...list.children],questions=items.map(x=>clean(x.textContent));list.className='snow-discussion-list';list.replaceChildren();let index=0,widget;
 const buttons=questions.map((q,i)=>button(list,q,()=>{if(i===index)return;widget?.reset();index=i;buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));},''));
 buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===0)));
 widget=feedbackWidget(card,{task:()=>questions[index],record:true,limit:60,reference:typeof reference==='function'?()=>index<2?reference():'':reference});
}
discussion('readingDiscussion',()=>$('readingText').innerText);discussion('watchDiscussion','');
for(const [id,task] of [['guidedFinalText','Write an 80–100 word story about a snowboarder, with a beginning, challenge and result.'],['independentFinalText','Write 80–100 words: What makes a snowboarder successful? Give reasons and an example.']]){
 const draft=$(id);if(draft)feedbackWidget(draft.parentElement,{task,draft,written:true});
}
const capture=$('snow-selected');
function selectionReading(){const sel=getSelection(),str=clean(sel?.toString());if(!str||str.length>180||!$('readingText').contains(sel.anchorNode)||!$('readingText').contains(sel.focusNode))return;capture.value=str}
$('readingText').addEventListener('mouseup',selectionReading);$('readingText').addEventListener('touchend',()=>setTimeout(selectionReading,40));document.addEventListener('selectionchange',()=>{if(document.activeElement!==capture)selectionReading()});
for(const [id,kind] of [['snow-save-reading-word','words'],['snow-save-reading-grammar','grammar']])$(id).addEventListener('click',async()=>{const btn=$(id),status=$('snow-reading-save-status');btn.disabled=true;try{status.textContent=await saveStock(kind,capture.value,{source:'Sports A2 · Reading'});}catch(e){status.textContent=e.message}finally{btn.disabled=false}});
function showPractice(root,data,target,kind){
 root.replaceChildren();const stages=[['recognition','1. Recognize'],['retrieval','2. Retrieve'],['production','3. Produce']];
 for(const [key,label] of stages){const exercise=data[key],card=text(root,'div','','item');text(card,'strong',label);text(card,'p',exercise.prompt);
  const response=key==='recognition'?document.createElement('select'):document.createElement(key==='production'?'textarea':'input');
  if(key==='recognition'){response.add(new Option('Choose an answer',''));exercise.options.forEach(o=>response.add(new Option(o,o)));}else{response.placeholder=key==='retrieval'?'Recall the answer':'Create your own sentence';response.setAttribute('aria-label',label);}
  card.append(response);const actions=text(card,'div','','actions'),status=text(card,'p','','snow-status');status.setAttribute('role','status');
  button(actions,'Check',async e=>{if(!clean(response.value)){status.textContent='Enter an answer first.';return;}
   if(key==='recognition'){status.textContent=norm(response.value)===norm(exercise.options[exercise.answerIndex])?'Correct. '+exercise.explanation:'Try again.';return;}
   if(key==='retrieval'&&norm(response.value)===norm(exercise.answer)){status.textContent='Correct.';return;}
   const b=e.currentTarget;b.disabled=true;status.textContent='Checking…';try{const d=await post('/api/feedback',{mode:'stock_assess',target,answer:response.value,kind:kind==='words'?'word':'grammar',context:exercise.prompt});status.textContent=d.feedback+(d.better?' · '+d.better:'');}catch(e){status.textContent=e.message}finally{b.disabled=false}
  });
  button(actions,key==='production'?'Show model':'Show answer',()=>{status.textContent=key==='recognition'?exercise.options[exercise.answerIndex]+' · '+exercise.explanation:key==='retrieval'?exercise.answer:exercise.model},'btn secondary');
 }
}
const stocks=[];
for(const host of document.querySelectorAll('.snow-stock')){
 const kind=host.dataset.kind,heading=kind==='words'?'expression':'grammar pattern',controls=text(host,'div','','snow-capture'),input=text(controls,'input');input.placeholder='Add a new '+heading;input.setAttribute('aria-label',input.placeholder);
 const status=text(host,'p','','snow-status');status.setAttribute('role','status');let entries=[],ctx=null,ticket=0,selected=null;
 const rows=text(host,'div','','snow-stock-rows'),practice=text(host,'div','','snow-practice');
 const generate=button(host,'Generate practice',async()=>{if(!selected){status.textContent='Select one saved '+heading+' first.';return;}const target=stockLabel(selected),rev=ticket;generate.disabled=true;status.textContent='Generating three stages…';try{const data=await post('/api/feedback',{mode:'snow_stock_practice',target,stockKind:kind});if(rev!==ticket||stockLabel(selected||{content:{type:kind,item:{}}})!==target)return;showPractice(practice,data,target,kind);status.textContent='Practice ready.';}catch(e){if(rev===ticket)status.textContent=e.message}finally{generate.disabled=false}});
 const add=button(controls,'+ Save',async()=>{add.disabled=true;try{status.textContent=await saveStock(kind,input.value);input.value='';await load();}catch(e){status.textContent=e.message}finally{add.disabled=false}});
 async function load(){const rev=++ticket;selected=null;rows.replaceChildren();practice.replaceChildren();status.textContent='Loading your Stock…';try{ctx=await account();entries=await rowsFor(ctx);if(rev!==ticket)return;status.textContent=ctx.user?'Signed in · saved to your Webilang account.':'Guest · saved on this device. Sign in to sync your account.';if(!entries.some(x=>x.content.type===kind))text(rows,'p','Nothing saved yet. Add an item from Reading or feedback.','small');for(const row of entries.filter(x=>x.content.type===kind)){
  const line=text(rows,'div','','snow-stock-row'),radio=text(line,'input');radio.type='radio';radio.name='snow-stock-'+kind;radio.id='snow-stock-'+row.id;radio.addEventListener('change',()=>selected=row);const label=text(line,'label',stockLabel(row));label.htmlFor=radio.id;if(row.content.item.source)text(label,'small',row.content.item.source);
  button(line,'Remove',async()=>{if(!confirm('Remove this saved item?'))return;try{await removeStock(row,ctx);await load()}catch(e){status.textContent=e.message}},'btn secondary');
 }}catch(e){if(rev===ticket){rows.replaceChildren();status.textContent=e.message}}}
 stocks.push({load,host});document.querySelector('[data-tab="'+(kind==='words'?'mywords':'mygrammar')+'"]').addEventListener('click',load);
}
const plans={story:['Tell a comeback story','Warm-up → comic → expressions → supported retelling → record and review'],reading:['Explain the history of snowboarding','Pronunciation → read → comprehension → discussion → save useful language'],vocabulary:['Use sports expressions independently','Recognize → retrieve → describe a picture'],grammar:['Narrate past events and rules','Notice forms → controlled practice → spoken story'],listening:['Understand a real interview','Prepare → watch → comprehension → summary → discussion'],speaking:['Give an opinion and reasons','Spin → plan → record → review'],writing:['Organize and improve a paragraph','Plan → write → self-check → AI / teacher review'],roleplay:['Negotiate and defend an opinion','Prepare → act out → reflect'],mywords:['Learn personally selected vocabulary','Select → recognize → retrieve → produce'],mygrammar:['Develop personally selected grammar','Select → recognize → retrieve → produce'],game:['Retrieve key language','Complete the mission → review answers']};
for(const [id,[aim,steps]] of Object.entries(plans)){const panel=$(id);if(panel){const strip=document.createElement('div');strip.className='snow-lesson';text(strip,'span','Goal: '+aim);text(strip,'span',steps);panel.prepend(strip);}}
const watch=$('listening'),frame=$('snow-video');let player,initialized=false,attached=false;
function videoError(code){$('snow-video-frame').hidden=true;$('snow-video-frame').style.display='none';$('snow-video-status').textContent=code===101||code===150?'This video cannot be embedded by permission of its owner. Watch it on YouTube.':'The embedded video could not start. Use the YouTube link below.'}
function attachPlayer(){if(attached||!window.YT?.Player)return;try{player=new YT.Player(frame,{events:{onError:e=>videoError(e.data)}});attached=true;}catch{}}
function videoInit(){if(initialized)return;initialized=true;const url=new URL('https://www.youtube.com/embed/MT5p6h9kh18');url.searchParams.set('enablejsapi','1');url.searchParams.set('playsinline','1');url.searchParams.set('rel','0');url.searchParams.set('origin',location.origin);frame.src=url.href;
 if(window.YT?.Player){attachPlayer();return;}const previous=window.onYouTubeIframeAPIReady;window.onYouTubeIframeAPIReady=()=>{try{previous?.()}finally{attachPlayer()}};const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';script.async=true;script.onerror=()=>{$('snow-video-status').textContent='If the embedded player does not load, open the video on YouTube.';};document.head.append(script);}
document.querySelector('[data-tab="listening"]').addEventListener('click',videoInit);
new MutationObserver(()=>{if(watch.classList.contains('active'))videoInit();else try{player?.pauseVideo()}catch{}}).observe(watch,{attributes:true,attributeFilter:['class']});
document.querySelectorAll('.tabs [data-tab]').forEach(x=>x.addEventListener('click',()=>{for(const state of states)if(!state.root.closest('.panel')?.classList.contains('active'))state.stop()}));
$('resetPageAll').addEventListener('click',()=>{for(const state of states)state.reset();capture.value='';$('snow-reading-save-status').textContent='Your saved personal Stocks are not deleted.'});
window.addEventListener('pagehide',()=>{for(const state of states)state.reset()});
