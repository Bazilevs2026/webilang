/* Simple human-teacher training controls. No model fine-tuning, no audio
 * recording, no automatic rule extraction from learner messages. */
(()=>{
 'use strict';
 const el=id=>document.getElementById(id),L=window.WebilangTeachAI,TABLE='webilang_classroom_teaching_rules';
 let owner='',avatar='chaz',cloud=[],temporary=[],loaded=false,busy=false,epoch=0,edit=null,visible=false,lastLoad=0;
 const host=()=>!guest&&!privateAI&&teacherReady&&api?.self?.roomState==='joined'&&!!teacherOwner;
 const status=t=>el('wlTeachStatus').textContent=t;
 const scopeLabel=s=>s==='all'?'All my AI teachers':s==='lesson'?'This lesson only':s[0].toUpperCase()+s.slice(1);
 const records=()=>[...temporary,...cloud];
 function context(which){if(!host()||owner!==teacherOwner)return [];return L.applicable(records(),which).map(r=>({...r,enabled:true}));}
 function controls(){
  const valid=host()&&!busy;
  el('wlTeachSave').disabled=!valid;el('wlTeachInstruction').disabled=!valid;el('wlTeachScope').disabled=!valid||!!edit;
  el('wlTeachSave').textContent=edit?'Save changes':'Teach AI';el('wlTeachCancel').classList.toggle('hidden',!edit);
  el('wlTeachReload').disabled=!valid;el('wlTeachCount').textContent='('+records().length+' saved · '+context(avatar).length+' used)';
 }
 function render(){
  controls();const root=el('wlTeachList');root.replaceChildren();
  if(!records().length){const p=document.createElement('p');p.className='muted';p.textContent='No new teaching rules yet.';root.append(p);return;}
  for(const r of records()){
   const row=document.createElement('article'),title=document.createElement('strong'),p=document.createElement('p');
   title.textContent=scopeLabel(r.scope)+(r.enabled?'':' · Disabled');p.textContent=r.instruction;row.append(title,p);
   for(const [label,action] of [['Edit',()=>beginEdit(r)], [r.enabled?'Disable':'Enable',()=>void mutate(r,{enabled:!r.enabled})],['Delete',()=>void remove(r)]]){
    const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=label;b.disabled=busy;b.onclick=action;row.append(b);
   }root.append(row);
  }
 }
 function clearEdit(){edit=null;el('wlTeachInstruction').value='';el('wlTeachScope').value='all';controls();}
 function beginEdit(r){if(!host()||busy)return;edit={id:r.id,scope:r.scope};el('wlTeachInstruction').value=r.instruction;el('wlTeachScope').value=r.scope==='all'||r.scope==='lesson'?r.scope:'avatar';status('Editing '+scopeLabel(r.scope)+'.');controls();el('wlTeachInstruction').focus();}
 async function load(){
  if(!host()||busy)return;const uid=owner,g=epoch;busy=true;lastLoad=Date.now();controls();
  try{
   const result=await authClient.from(TABLE).select('id,scope,instruction,enabled,updated_at').eq('teacher_id',uid).order('updated_at',{ascending:false}).limit(100);
   if(g!==epoch||uid!==owner||!host())return;if(result.error)throw result.error;
   cloud=(result.data||[]).filter(r=>r&&L.scopes.includes(r.scope)&&r.scope!=='lesson'&&L.clean(r.instruction));loaded=true;status('Saved teaching rules loaded.');
  }catch{if(g===epoch){loaded=false;cloud=[];status('Cloud teaching rules unavailable. Run the Teach AI SQL migration, or choose This lesson only.');}}
  finally{if(g===epoch){busy=false;render();}}
 }
 async function save(){
  if(!host()||busy||owner!==teacherOwner)return;const instruction=L.clean(el('wlTeachInstruction').value),choice=el('wlTeachScope').value,scope=edit?.scope||(choice==='avatar'?avatar:choice);
  if(!instruction||!L.scopes.includes(scope)){status('Enter a teaching instruction first.');return;}
  if(edit){const r=records().find(x=>x.id===edit.id&&x.scope===edit.scope);if(!r){clearEdit();status('That rule is no longer available.');return;}const ok=await mutate(r,{instruction});if(ok)clearEdit();return;}
  const existing=records().find(r=>r.scope===scope&&r.instruction.trim().toLowerCase()===instruction.toLowerCase());if(existing){status('This rule is already saved. You can enable or edit it below.');return;}
  if(records().filter(r=>r.enabled).length>=L.LIMIT){status('You have 12 active rules. Disable an older rule first.');return;}
  if(scope==='lesson'){temporary.unshift({id:'lesson-'+crypto.randomUUID(),scope,instruction,enabled:true,updated_at:new Date().toISOString()});clearEdit();status('Applied for this lesson.');render();return;}
  if(!loaded){status('Permanent memory needs the Teach AI SQL migration. Choose This lesson only to use it now.');return;}
  if(cloud.length>=100){status('The rule library is full. Delete an unused rule first.');return;}
  const g=epoch,uid=owner;busy=true;render();
  try{const r=await authClient.from(TABLE).insert({teacher_id:uid,scope,instruction,enabled:true}).select('id,scope,instruction,enabled,updated_at').single();
   if(g!==epoch||uid!==owner||!host())return;if(r.error||!r.data)throw Error('Save failed');cloud.unshift(r.data);clearEdit();status('Saved. Applies to '+scopeLabel(scope)+'.');}
  catch{if(g===epoch)status('Could not save this rule. Your text has been retained.');}
  finally{if(g===epoch){busy=false;render();}}
 }
 async function mutate(r,change){
  if(!host()||busy||!records().includes(r))return false;
  if(change.enabled===true&&!r.enabled&&records().filter(x=>x.enabled).length>=L.LIMIT){status('Disable another active rule first.');return false;}
  const patch={...change,updated_at:new Date().toISOString()};
  if(r.scope==='lesson'){Object.assign(r,patch);status('Lesson rule updated.');render();return true;}
  if(!loaded)return false;const g=epoch,uid=owner;busy=true;render();
  try{const out=await authClient.from(TABLE).update(patch).eq('teacher_id',uid).eq('id',r.id).select('id,scope,instruction,enabled,updated_at').single();if(g!==epoch||!host()||uid!==owner)return false;if(out.error||!out.data)throw Error('Update failed');cloud=cloud.map(x=>x.id===r.id?out.data:x);status('Teaching rule updated.');return true;}
  catch{if(g===epoch)status('Could not update the rule.');return false;}finally{if(g===epoch){busy=false;render();}}
 }
 async function remove(r){
  if(!host()||busy||!confirm('Delete this teaching rule?'))return;
  if(r.scope==='lesson'){temporary=temporary.filter(x=>x.id!==r.id);if(edit?.id===r.id)clearEdit();status('Lesson rule removed.');render();return;}
  if(!loaded)return;const g=epoch,uid=owner;busy=true;render();
  try{const out=await authClient.from(TABLE).delete().eq('teacher_id',uid).eq('id',r.id).select('id');if(g!==epoch||!host()||uid!==owner)return;if(out.error||!out.data?.length)throw Error('Delete failed');cloud=cloud.filter(x=>x.id!==r.id);if(edit?.id===r.id)clearEdit();status('Teaching rule deleted.');}
  catch{if(g===epoch)status('Could not delete the rule.');}finally{if(g===epoch){busy=false;render();}}
 }
 function reset(){++epoch;owner='';cloud=[];temporary=[];loaded=false;busy=false;lastLoad=0;visible=false;edit=null;el('wlTeachInstruction').value='';el('wlTeachScope').value='all';el('wlTeachPanel').classList.add('hidden');el('wlTeachOpen').setAttribute('aria-expanded','false');el('wlTeachArea').classList.add('hidden');el('wlTeachList').replaceChildren();el('wlTeachLibrary').open=false;status('');}
 function sync(joined,which){
  const valid=joined&&host();if(!valid){if(owner)reset();return;}
  avatar=which;el('wlTeachArea').classList.remove('hidden');
  if(owner!==teacherOwner){reset();owner=teacherOwner;el('wlTeachArea').classList.remove('hidden');void load();}
  if(visible)controls();
 }
 el('wlTeachOpen').onclick=()=>{if(!host())return;visible=!visible;el('wlTeachPanel').classList.toggle('hidden',!visible);el('wlTeachOpen').setAttribute('aria-expanded',String(visible));if(visible){if(!loaded&&!busy&&Date.now()-lastLoad>10000)void load();render();el('wlTeachInstruction').focus();}};
 el('wlTeachSave').onclick=()=>void save();el('wlTeachReload').onclick=()=>void load();el('wlTeachCancel').onclick=()=>{clearEdit();status('Edit cancelled.');};
 window.classroomTeachAI={sync,reset,context};sync(host(), 'chaz');
})();
