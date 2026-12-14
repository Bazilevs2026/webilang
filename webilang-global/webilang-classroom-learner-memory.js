/* Account recognition and consented classroom lesson notes.
   Ephemeral signaling; account claims are encrypted and validated server-side. */
(()=>{
 'use strict';
 const el=id=>document.getElementById(id),TYPE='WL_LEARNER_ID_V1',TABLE='webilang_classroom_learner_memory';
 let claim=null,channel=null,listener=null,timer=0,owner='',rows=new Map(),loaded=false,loading=false,generation=0,lastSent=0,busy=false,lastLoadAttempt=0;
 const verified=new Map(),pending=new Map(),rejected=new Map(),revoked=new Set();
 const host=()=>!guest&&!privateAI&&teacherReady&&api?.self?.roomState==='joined';
 const joined=()=>api?.self?.roomState==='joined';
 const peer=id=>sharePeers().find(p=>identityMatches(p,id));
 const rowKey=id=>'manual-'+id;
 const learners=()=>[...verified.values(),...(window.classroomKostya?.manualLearners?.()||[]).filter(p=>![...verified.values()].some(v=>v.name===p.name)).map(p=>({...p,key:rowKey(p.id),manual:true}))];
 const selected=()=>learners().find(x=>x.key===el('wlRecognizedStudent').value);
 const note=s=>el('wlLessonMemoryStatus').textContent=s;
 function setClaim(value){claim=typeof value==='string'&&value.length<=7000?value:null;lastSent=0;el('wlLearnerPrivacy').classList.toggle('hidden',!claim);}
 async function load(){
  if(!host()||loading||loaded||!authClient)return;const uid=teacherOwner,g=generation;loading=true;lastLoadAttempt=Date.now();
  try{const r=await authClient.from(TABLE).select('profile_key,name,note,previous_lesson').eq('teacher_id',uid).limit(200);if(g!==generation||uid!==teacherOwner)return;if(r.error)throw r.error;rows=new Map((r.data||[]).map(x=>[x.profile_key,x]));loaded=true;render(true);}
  catch{if(g===generation)note('Cloud lesson memory is not activated. Apply the classroom memory SQL migration.');}
  finally{if(g===generation)loading=false;}
 }
 function render(force=false){
  if(!host())return;const names=[...verified.values()].map(x=>x.name);
  el('wlRecognizedStatus').textContent=names.length?'Recognised: '+names.join(', '):'No signed-in students have shared their learning profile yet.';
  const s=el('wlRecognizedStudent'),old=s.value,list=learners(),sig=JSON.stringify(list.map(x=>[x.key,x.name]));
  if(s.dataset.sig!==sig){s.dataset.sig=sig;s.replaceChildren(new Option('Select student',''));for(const p of list)s.append(new Option(p.name+(p.manual?' · guest':''),p.key));if(list.some(p=>p.key===old))s.value=old;else if(list.length===1)s.value=list[0].key;force=true;}
  if(force)el('wlPreviousLesson').value=rows.get(s.value)?.previous_lesson||'';
  const p=selected();el('wlDraftLessonMemory').disabled=!p||busy;el('wlSaveLessonMemory').disabled=!p||busy||!loaded;el('wlDeleteLessonMemory').disabled=!p||busy||!loaded;
 }
 function context(){
  if(!host())return [];
  return [...verified.values()].filter(p=>Date.now()-p.seen<25000&&peer(p.peerId)).map(p=>{const r=rows.get(p.key);return {name:p.name,note:[r?.previous_lesson?'Teacher-reviewed previous lesson: '+r.previous_lesson:'',p.review?.length?'Recent private AI practice targets: '+p.review.join('; '):'',p.goals?'Learning goals: '+p.goals:'',p.note,r?.note||''].filter(Boolean).join('\n').slice(0,700),self:false};}).slice(0,8);
 }
 function manualProfiles(local){if(!host()||!loaded)return local.slice(0,100);const cloud=[...rows.values()].filter(r=>r.profile_key.startsWith('manual-')).map(r=>({id:r.profile_key.slice(7),name:r.name,note:r.note,previous_lesson:r.previous_lesson}));return [...cloud,...local.filter(p=>!cloud.some(c=>c.id===p.id))].slice(0,100);}
 async function write(key,name,n,prev){
  if(!host()||!loaded||!authClient)return false;const uid=owner,g=generation;const record={teacher_id:uid,profile_key:key,name:String(name).slice(0,60),note:String(n||'').slice(0,1000),previous_lesson:String(prev||'').slice(0,1000),updated_at:new Date().toISOString()};
  try{const r=await authClient.from(TABLE).upsert(record,{onConflict:'teacher_id,profile_key'});if(r.error)throw r.error;if(g!==generation||uid!==owner)return false;rows.set(key,record);return true;}catch{return false;}
 }
 async function erase(key){
  if(!host()||!loaded)return false;const uid=owner,g=generation;try{const r=await authClient.from(TABLE).delete().eq('teacher_id',uid).eq('profile_key',key);if(r.error||g!==generation)return false;rows.delete(key);return true;}catch{return false;}
 }
 async function saveManual(p){if(!loaded){note('Manual profile saved in this browser; cloud memory is unavailable.');return;}const ok=await write(rowKey(p.id),p.name,p.note,rows.get(rowKey(p.id))?.previous_lesson||'');note(ok?'Manual profile saved to cloud.':'Cloud save failed; browser copy retained.');}
 async function deleteManual(id){if(loaded&&!await erase(rowKey(id)))note('Cloud deletion failed. Please retry.');}
 function forget(id){if(verified.delete(id)){render(true);window.classroomKostya?.forgetLearnerContext?.();}}
 async function received(e){
  if(!host()||e?.type!==TYPE||typeof e.peerId!=='string')return;const p=peer(e.peerId);if(!p||isRoomTeacher(p))return;const id=p.id;
  const raw=e.payload?.claim;
  if(raw===''){revoked.add(id);pending.delete(id);forget(id);rejected.delete(id);return;}
  if(revoked.has(id))return;
  if(typeof raw!=='string'||raw.length>7000)return;
  const existing=verified.get(id);if(existing?.claim===raw){existing.seen=Date.now();return;}
  if(pending.has(id)||Date.now()-(rejected.get(id)||0)<15000)return;
  const attempt=Symbol();pending.set(id,attempt);const g=generation;
  try{const token=(await authClient.auth.getSession()).data.session?.access_token;if(!token)return;
   // SDK's server-issued participant identity may appear as id or userId.
   let result=null;for(const participantId of [...new Set([p.id,p.userId].filter(Boolean))]){
    const r=await fetch('/api/webilang-rtk',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({action:'recognizeClassroomStudent',invite:roomInvite,resume:roomResume,participantId,claim:raw}),signal:AbortSignal.timeout(12000)});if(r.ok){result=await r.json();break;}if(r.status!==403)break;
   }
   if(g!==generation||pending.get(id)!==attempt||revoked.has(id)||!host()||!peer(id)||!result||typeof result.key!=='string'||typeof result.name!=='string'){if(g===generation)rejected.set(id,Date.now());return;}
   if([...verified.values()].some(v=>v.key===result.key&&v.peerId!==id))return;
   verified.set(id,{...result,claim:raw,peerId:id,seen:Date.now()});render(true);
  }catch{if(g===generation)rejected.set(id,Date.now());}finally{if(pending.get(id)===attempt)pending.delete(id);}
 }
 function pulse(){
  if(!joined())return;
  if(guest&&claim&&channel&&Date.now()-lastSent>7000){lastSent=Date.now();Promise.resolve().then(()=>channel.broadcastMessage(TYPE,{claim})).catch(()=>{});}
  if(host()){for(const [id,p] of verified)if(!peer(id)||Date.now()-p.seen>25000)forget(id);for(const id of revoked)if(!peer(id))revoked.delete(id);}
 }
 function disconnect(){clearInterval(timer);timer=0;if(channel&&listener){try{channel.off('broadcastedMessage',listener);}catch{channel.removeListener?.('broadcastedMessage',listener);}}channel=null;listener=null;}
 function reset(){++generation;disconnect();owner='';rows.clear();verified.clear();pending.clear();rejected.clear();revoked.clear();loaded=false;loading=false;busy=false;lastSent=0;el('wlLearnerPrivacy').classList.toggle('hidden',!claim);el('wlRecognizedStudent').dataset.sig='';el('wlPreviousLesson').value='';}
 function sync(isJoined){
  if(!isJoined){if(channel){++generation;disconnect();pending.clear();rejected.clear();if(loading){loading=false;loaded=false;}if(verified.size){verified.clear();window.classroomKostya?.forgetLearnerContext?.();}}return;}
  const uid=host()?teacherOwner:'';if(uid!==owner){++generation;owner=uid;rows.clear();verified.clear();pending.clear();rejected.clear();revoked.clear();loaded=false;loading=false;if(uid)void load();}
  const c=api?.participants;if(c&&c!==channel){disconnect();channel=c;listener=received;channel.on?.('broadcastedMessage',listener);timer=setInterval(pulse,1500);pulse();}
  if(host()){if(!loaded&&!loading&&uid!==''&&!rows.size&&Date.now()-lastLoadAttempt>30000)void load();render();}
 }
 el('wlRecognizedStudent').onchange=()=>render(true);
 el('wlDraftLessonMemory').onclick=async()=>{const p=selected();if(!p||busy||!confirm('Use recent mixed classroom dialogue to draft a non-sensitive lesson note? Review it before saving.'))return;busy=true;render();const g=generation;
  try{const result=await window.classroomKostya?.draftLessonMemory();if(g===generation&&selected()?.key===p.key){el('wlPreviousLesson').value=String(result?.note||'').slice(0,1000);note('Review or edit the suggestion before saving.');}}
  catch{if(g===generation)note('Could not generate a note. You can enter one manually.');}finally{if(g===generation){busy=false;render();}}};
 el('wlSaveLessonMemory').onclick=async()=>{const p=selected(),text=el('wlPreviousLesson').value.trim();if(!p||busy||!loaded||!text||!confirm('Save this agreed learning note for future lessons with this student?'))return;busy=true;render();const g=generation;const ok=await write(p.key,p.name,p.manual?p.note:rows.get(p.key)?.note||'',text);if(g===generation){busy=false;note(ok?'Saved for the next lesson.':'Could not save lesson memory.');render();}};
 el('wlDeleteLessonMemory').onclick=async()=>{const p=selected();if(!p||busy||!confirm('Delete this saved classroom lesson note?'))return;const ok=p.manual?await write(p.key,p.name,p.note,''):await erase(p.key);if(ok){el('wlPreviousLesson').value='';window.classroomKostya?.forgetLearnerContext?.();}note(ok?'Lesson note deleted.':'Could not delete the lesson note.');};
 el('wlStopRecognition').onclick=()=>{setClaim(null);if(channel)Promise.resolve().then(()=>channel.broadcastMessage(TYPE,{claim:''})).catch(()=>{});};
 window.classroomLearnerMemory={setClaim,sync,reset,context,manualProfiles,saveManual,deleteManual,speakerName:id=>{const p=verified.get(id);return host()&&p&&Date.now()-p.seen<25000&&peer(id)?p.name:'';}};
})();
