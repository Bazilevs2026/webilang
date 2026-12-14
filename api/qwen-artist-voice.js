const CLASSROOM_AUTH_URL = "https://molfznxvxuhuaklyfmmc.supabase.co";
const CLASSROOM_AUTH_PUBLIC_KEY = "sb_publishable_m4NmBJBx8Lnibu69Vwd1mQ_C5iPw0bI";
async function classroomTeacher(req) {
  const match=String(req.headers.authorization||'').match(/^Bearer ([A-Za-z0-9._-]{20,8192})$/i);
  if(!match)return {status:401,error:'Sign in to your Webilang teacher account first.'};
  const headers={apikey:CLASSROOM_AUTH_PUBLIC_KEY,Authorization:'Bearer '+match[1],Accept:'application/json'};
  try{
    const auth=await fetch(CLASSROOM_AUTH_URL+'/auth/v1/user',{headers,signal:AbortSignal.timeout(10000)});
    if(auth.status===401||auth.status===403)return {status:401,error:'Your Webilang session expired. Sign in again.'};
    if(!auth.ok)return {status:503,error:'Webilang authentication is temporarily unavailable.'};
    const user=await auth.json();
    if(typeof user.id!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(user.id))return {status:401,error:'Invalid Webilang session.'};
    const url=CLASSROOM_AUTH_URL+'/rest/v1/webilang_admins?select=user_id&user_id=eq.'+encodeURIComponent(user.id)+'&limit=1';
    const permission=await fetch(url,{headers,signal:AbortSignal.timeout(10000)});
    if(permission.status===401)return {status:401,error:'Your Webilang session expired. Sign in again.'};
    if(permission.status===403)return {status:403,error:'Classroom creation requires a verified Webilang administrator account.'};
    if(!permission.ok)return {status:503,error:'Unable to verify teacher permissions. Contact the Webilang administrator.'};
    const rows=await permission.json();
    if(!Array.isArray(rows)||!rows.some(r=>r?.user_id===user.id))return {status:403,error:'Classroom creation requires a verified Webilang administrator account.'};
    return {status:200,user};
  }catch(e){return {status:503,error:'Unable to verify your Webilang teacher session. Try again.'};}
}


const crypto=require('node:crypto');
const MODEL='qwen-audio-3.1-tts-flash';
const busy=new Set(),recent=new Map();
const safeCode=x=>typeof x==='string'&&/^[A-Za-z0-9_.-]{1,100}$/.test(x)?x:'';
function failure(message,status=502){const e=Error(message);e.publicStatus=status;return e;}
function checkedWav(value){
 if(typeof value!=='string'||value.length>2400000||!/^data:audio\/wav;base64,[A-Za-z0-9+/]+={0,2}$/.test(value))throw failure('Upload a PCM WAV sample under 1.8 MB.',400);
 const b=Buffer.from(value.slice(22),'base64');
 if(b.length<44||b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,12)!=='WAVE')throw failure('The sample is not a WAV file.',400);
 let fmt=null,bytes=0;
 for(let p=12;p+8<=b.length;){const id=b.toString('ascii',p,p+4),n=b.readUInt32LE(p+4),start=p+8;if(start+n>b.length)throw failure('Incomplete WAV sample.',400);
 if(id==='fmt '&&n>=16)fmt={format:b.readUInt16LE(start),channels:b.readUInt16LE(start+2),rate:b.readUInt32LE(start+4),bits:b.readUInt16LE(start+14)};
 if(id==='data')bytes+=n;p=start+n+(n%2);}
 if(!fmt||fmt.format!==1||fmt.channels!==1||fmt.bits!==16||fmt.rate<16000||fmt.rate>48000)throw failure('Use mono 16-bit PCM WAV, 16–48 kHz.',400);
 const duration=bytes/(fmt.rate*2);if(duration<5||duration>30)throw failure('Choose 5–30 seconds of clear speech (10–20 recommended).',400);
 return value;
}
async function ownerArtist(req,owner,id){
 const q=new URLSearchParams({select:'id,name',owner_id:'eq.'+owner,id:'eq.'+id,limit:'1'});
 const r=await fetch(CLASSROOM_AUTH_URL+'/rest/v1/webilang_artists?'+q,{headers:{apikey:CLASSROOM_AUTH_PUBLIC_KEY,Authorization:req.headers.authorization},signal:AbortSignal.timeout(8000),redirect:'error'});
 if(!r.ok)throw failure('Unable to verify artist catalog.',503);
 const rows=await r.json();if(!Array.isArray(rows)||!rows.some(x=>x.id===id))throw failure('Artist not found in your private catalog.',404);
}
async function qwen(base,key,path,payload){
 const r=await fetch(base+path,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(25000),redirect:'error'});
 let d;try{d=await r.json()}catch{throw failure('Qwen returned an unreadable response.');}
 if(!r.ok||d.code)throw failure('Qwen '+path.split('/').pop()+' failed (HTTP '+r.status+(safeCode(d.code)?' · '+safeCode(d.code):'')+').'+(safeCode(d.request_id)?' Request ID: '+safeCode(d.request_id):''));
 return d;
}
const ENROLL='/services/audio/tts/customization';
async function list(base,key,prefix){
 const d=await qwen(base,key,ENROLL,{model:'voice-enrollment',input:{action:'list_voice',prefix,page_size:10,page_index:0}});
 if(!Array.isArray(d.output?.voice_list))throw failure('Qwen did not return a voice list.');
 return d.output.voice_list.filter(v=>typeof v.voice_id==='string'&&v.voice_id.startsWith(MODEL+'-'+prefix+'-')&&v.target_model===MODEL).map(v=>({id:v.voice_id,status:String(v.status||''),created:String(v.gmt_create||'')}));
}
module.exports=async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST')return res.status(405).json({error:'POST required.'});
 const auth=await classroomTeacher(req);if(auth.status!==200)return res.status(auth.status).json({error:auth.error});
 let b=req.body;try{if(typeof b==='string'){if(b.length>2500000)throw Error();b=JSON.parse(b);}}catch{return res.status(400).json({error:'Invalid request.'});}
 if(!b||!['list','clone','preview','delete'].includes(b.action)||typeof b.artistId!=='string'||!/^[a-z0-9][a-z0-9-]{0,79}$/.test(b.artistId))return res.status(400).json({error:'Select an artist and valid action.'});
 const key=process.env.ALIBABA_QWEN_API_KEY||process.env.DASHSCOPE_API_KEY,ws=process.env.ALIBABA_QWEN_WORKSPACE_ID;
 if(!key||!/^ws-[a-zA-Z0-9]+$/.test(ws||''))return res.status(503).json({error:'Existing Qwen API key or Singapore workspace is missing.'});
 const owner=auth.user.id,scope=owner+':'+b.artistId,prefix=crypto.createHash('sha256').update('webilang-artist-voice-v1:'+scope).digest('hex').slice(0,10),base='https://'+ws+'.ap-southeast-1.maas.aliyuncs.com/api/v1';
 const now=Date.now();for(const [k,t] of recent)if(now-t>60000)recent.delete(k);
 if(busy.has(owner)||busy.size>=4||now-(recent.get(owner)||0)<1500)return res.status(429).json({error:'One voice request at a time. Try again shortly.'});
 busy.add(owner);recent.set(owner,now);
 try{
  await ownerArtist(req,owner,b.artistId);
  const voices=await list(base,key,prefix);
  if(b.action==='list')return res.status(200).json({voices,model:MODEL});
  if(b.action==='clone'){
   if(b.consent!==true||!['ru','en','auto'].includes(b.sampleLanguage))throw failure('Confirm voice permission and sample language.',400);
   if(voices.length)throw failure('This artist already has a cloned voice. Preview it or explicitly delete it before creating another.',409);
   const audio=checkedWav(b.audio);
   const d=await qwen(base,key,ENROLL,{model:'voice-enrollment',input:{action:'create_voice',target_model:MODEL,prefix,audio,...(b.sampleLanguage==='auto'?{}:{language_hints:[b.sampleLanguage]})}});
   const id=d.output?.voice_id;if(typeof id!=='string'||!id.startsWith(MODEL+'-'+prefix+'-'))throw failure('Voice creation returned an unexpected ID. Refresh saved voices before retrying.');
   return res.status(200).json({voices:[{id,status:'Created',created:new Date().toISOString()}],model:MODEL});
  }
  const voice=voices.find(v=>v.id===b.voiceId);if(!voice)throw failure('Voice not found for this artist. Refresh saved voices.',404);
  if(b.action==='delete'){
   if(b.confirm!==true)throw failure('Confirm permanent deletion.',400);
   await qwen(base,key,ENROLL,{model:'voice-enrollment',input:{action:'delete_voice',voice_id:voice.id}});
   return res.status(200).json({voices:voices.filter(v=>v.id!==voice.id),model:MODEL});
  }
  const text=typeof b.text==='string'?b.text.trim():'';
  if(!text||text.length>500)throw failure('Enter English preview text (1–500 characters).',400);
  const d=await qwen(base,key,'/services/audio/tts/SpeechSynthesizer',{model:MODEL,input:{text,voice:voice.id,format:'mp3',language_hints:['en']}});
  const url=new URL(d.output?.audio?.url||'');
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.port||!/(^|\.)aliyuncs\.com$|(^|\.)alibabacloud\.com$/.test(url.hostname))throw failure('Unexpected Qwen audio URL.');
  if(url.protocol==='http:')url.protocol='https:';
  const f=await fetch(url,{signal:AbortSignal.timeout(10000),redirect:'error'});if(!f.ok)throw failure('Unable to download preview audio.');
  const chunks=[];let total=0;for await(const chunk of f.body){total+=chunk.length;if(total>3000000)throw failure('Preview audio exceeds size limit.');chunks.push(Buffer.from(chunk));}
  const out=Buffer.concat(chunks);if(!out.length)throw failure('Empty preview audio.');
  res.setHeader('Content-Type','audio/mpeg');return res.status(200).end(out);
 }catch(e){return res.status(e.publicStatus||502).json({error:e.publicStatus?e.message:'Voice request failed or timed out. Refresh saved voices before retrying.'});}
 finally{busy.delete(owner);}
};
