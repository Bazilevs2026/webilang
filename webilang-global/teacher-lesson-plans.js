import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from '/student-memory/config.js';
const db=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const $=id=>document.getElementById(id);
const table='webilang_teacher_lesson_plans';
let user=null, editing=null, page=0, archive=false, epoch=0, listEpoch=0;
const fields=['title','module','level','minutes','objective','brief','body'];
function status(message,error=false){$('status').textContent=message;$('status').classList.toggle('err',error);}
function button(label,fn,secondary=false){const b=document.createElement('button');b.type='button';b.textContent=label;if(secondary)b.className='secondary';b.onclick=fn;return b;}
function meta(p){return p.level+' · '+p.minutes+' min · '+(p.owner_id?'My plan':'Webilang resource');}
async function loadList(){
 const e=++listEpoch, u=user?.id;
 if(!u)return;
 $('list').textContent='Loading…';
 try{
 const start=archive?page*10:0;
 const {data,error,count}=await db.from(table).select('id,title,level,minutes,created_at,owner_id',{count:'exact'}).order('created_at',{ascending:false}).order('id',{ascending:false}).range(start,start+9);
 if(e!==listEpoch||user?.id!==u)return;
 if(error)throw error;
 $('list').replaceChildren();$('listTitle').textContent=archive?'All lesson plans':'Recent lesson plans';
 $('all').textContent=archive?'Back to recent plans':'View all lesson plans';
 $('prev').hidden=!archive||page===0;$('next').hidden=!archive||start+10>=count;
 $('pageInfo').textContent=count?((start+1)+'–'+Math.min(start+10,count)+' of '+count):'No plans yet';
 for(const p of data){const row=document.createElement('div');row.className='plan row between';const left=document.createElement('div');const t=document.createElement('strong');t.textContent=p.title;const m=document.createElement('div');m.className='meta';m.textContent=meta(p);left.append(t,m);row.append(left,button('Open plan',()=>openPlan(p.id),true));$('list').append(row);}
 }catch(err){if(e===listEpoch)$('list').textContent='Could not load plans: '+err.message;}
}
async function openPlan(id){
 const u=user?.id;if(!u)return;
 try{const {data:p,error}=await db.from(table).select('*').eq('id',id).single();if(user?.id!==u)return;if(error)throw error;
 $('detail').hidden=false;$('detailTitle').textContent=p.title;$('detailMeta').textContent=meta(p);
 $('detailBody').textContent='Learning objective: '+p.objective+'\n\n'+p.body;
 const actions=$('detailActions');actions.replaceChildren(button('Print / save PDF',()=>window.print(),true),button('Use with Lukas',()=>useWithLukas(p)));
 if(!p.owner_id&&p.slug==='art-lab-finale'){const a=document.createElement('a');a.className='button secondary';a.href='/webilang-global/lesson-plans/art-lab-finale.pdf';a.target='_blank';a.rel='noopener';a.textContent='Original PDF';actions.append(a);}
 if(p.owner_id===u)actions.append(button('Edit plan',()=>openEditor(p),true));else actions.append(button('Make my own copy',()=>openEditor({...p,id:null,owner_id:u}),true));
 actions.append(button('Close',()=>{$('detail').hidden=true;},true));
 $('detail').scrollIntoView({behavior:'smooth'});
 }catch(err){status('Could not open plan: '+err.message,true);}
}
function useWithLukas(p){
 if(!user)return;
 try{sessionStorage.setItem('webilang.ai.studio.handoff.v1',JSON.stringify({v:1,source:'lesson-library',owner:user.id,created:Date.now(),student:'',topic:p.title,objective:p.objective,brief:p.brief,module:p.module,level:p.level,minutes:p.minutes,share:false,transcript:false}));location.assign('/webilang-global/webilang-classroom.html?studio=1');}catch(err){status('Could not load plan into classroom: '+err.message,true);}
}
function openEditor(p=null){if(!user)return;editing=p?.id||null;$('form').reset();$('editorHeading').textContent=editing?'Edit lesson plan':'New lesson plan';$('saveStatus').textContent='';
 if(p)for(const f of fields)$(f).value=String(p[f]??'');
 else {$('brief').value='Warm-up:\nMain task:\nRole-play / practice:\nReflection and feedback:';$('body').value='Learning outcomes:\n\nPreparation:\n\nTimed stages:\n\nRole cards / materials:\n\nUseful language:\n\nAssessment rubric (communication, vocabulary, grammar, task outcome):\n\nAdaptation:';}
 $('editor').hidden=false;$('editor').scrollIntoView({behavior:'smooth'});}
$('new').onclick=()=>openEditor();$('cancel').onclick=()=>{$('editor').hidden=true;editing=null;};
$('all').onclick=()=>{archive=!archive;page=0;loadList();};$('prev').onclick=()=>{page=Math.max(0,page-1);loadList();};$('next').onclick=()=>{page++;loadList();};
$('form').onsubmit=async ev=>{ev.preventDefault();if(!user)return;const u=user.id,p={};for(const f of fields)p[f]=$(f).value.trim();p.minutes=Number(p.minutes);$('save').disabled=true;$('saveStatus').textContent='Saving…';
 try{const request=editing?db.from(table).update(p).eq('id',editing).eq('owner_id',u):db.from(table).insert({...p,owner_id:u});const {data,error}=await request.select('id').single();if(error)throw error;if(user?.id!==u)return;$('editor').hidden=true;editing=null;archive=false;page=0;await loadList();await openPlan(data.id);}catch(err){$('saveStatus').textContent='Could not save: '+err.message;}finally{$('save').disabled=false;}};
async function authorize(){
 const n=++epoch;user=null;++listEpoch;$('library').hidden=true;$('detail').hidden=true;$('editor').hidden=true;$('signin').hidden=true;status('Checking your teacher account…');
 try{const {data:{user:who},error}=await db.auth.getUser();if(n!==epoch)return;if(error||!who){status('Sign in with your Webilang teacher account.');$('signin').hidden=false;return;}
 const {data:admin,error:err}=await db.from('webilang_admins').select('user_id').eq('user_id',who.id).maybeSingle();if(n!==epoch)return;if(err)throw err;if(!admin){status('Teacher access required.',true);return;}
 user=who;status('');$('library').hidden=false;await loadList();
 const id=new URLSearchParams(location.search).get('plan');if(id&&/^[0-9a-f-]{36}$/i.test(id))await openPlan(id);
 }catch(err){if(n===epoch)status('Could not verify access: '+err.message,true);}
}
await authorize();db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'||event==='SIGNED_IN')setTimeout(authorize,0);});
