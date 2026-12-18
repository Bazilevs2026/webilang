// Isolated LiveKit experiment. No changes to the production classroom.
const crypto = require('node:crypto');
const plans = require('../lib/lukas-universal-plans.js');
const SB = 'https://molfznxvxuhuaklyfmmc.supabase.co';
const PK = 'sb_publishable_m4NmBJBx8Lnibu69Vwd1mQ_C5iPw0bI';
const AGENT = 'webilang-lukas-lab';
const PREFIX = 'wl-lukas-lab-';
const engines = () => process.env.LIVEKIT_LAB_MULTI_ENGINE === '1' ? ['openai','openai-mini','qwen-3.8','qwen-3.5'] : ['openai'];
function voiceEngine(value) { const engine=value===undefined?'openai':value; if(!engines().includes(engine))throw Error('Selected voice engine is not enabled.'); return engine; }
const config = () => {
  const {LIVEKIT_LAB_ENABLED: enabled, LIVEKIT_URL: url, LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret} = process.env;
  if (enabled !== '1' || !url || !key || !secret) return null;
  try { const u = new URL(url); if (u.protocol !== 'wss:' || u.username || u.password || u.search || u.hash || u.pathname !== '/') return null;
    return {url:u.origin, http:'https://'+u.host,key,secret};
  } catch {return null;}
};
const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const mac = (s,p) => crypto.createHmac('sha256',s).update(p).digest('base64url');
function jwt(c, video, identity, name, ttl=60) {
  const now=Math.floor(Date.now()/1000);
  const payload=enc({iss:c.key,sub:identity||'webilang-lab-admin',name,nbf:now-5,exp:now+ttl,video});
  const unsigned=enc({alg:'HS256',typ:'JWT'})+'.'+payload;
  return unsigned+'.'+mac(c.secret,unsigned);
}
function invite(c, claim) {const p=enc(claim);return p+'.'+mac(c.secret,'wl-lukas-lab-invite:'+p);}
function unpack(c, token) {
  if(typeof token!=='string'||token.length>1800)return null;
  const [p,s,...rest]=token.split('.');
  if(!p||!s||rest.length)return null;
  const a=Buffer.from(s),b=Buffer.from(mac(c.secret,'wl-lukas-lab-invite:'+p));
  if(a.length!==b.length||!crypto.timingSafeEqual(a,b))return null;
  try {const x=JSON.parse(Buffer.from(p,'base64url').toString());
    return x.v===1&&/^wl-lukas-lab-[0-9a-f]{32}$/.test(x.room)&&/^(learner|supervisor)-[0-9a-f]{32}$/.test(x.id)&&Number.isSafeInteger(x.exp)&&x.exp>Date.now()?x:null;
  }catch{return null;}
}
async function teacher(req) {
  if(!/^Bearer [A-Za-z0-9._-]{20,8192}$/i.test(req.headers.authorization||''))return false;
  const headers={apikey:PK,Authorization:req.headers.authorization};
  const u=await fetch(SB+'/auth/v1/user',{headers,signal:AbortSignal.timeout(8000)});
  if(!u.ok)return false;
  const {id}=await u.json();if(!/^[0-9a-f-]{36}$/i.test(id||''))return false;
  const r=await fetch(SB+'/rest/v1/webilang_admins?select=user_id&user_id=eq.'+encodeURIComponent(id)+'&limit=1',{headers,signal:AbortSignal.timeout(8000)});
  return r.ok&&(await r.json()).some(x=>x.user_id===id);
}
async function rpc(c,service,method,body,grant){
  const r=await fetch(c.http+'/twirp/livekit.'+service+'/'+method,{method:'POST',headers:{Authorization:'Bearer '+jwt(c,grant),'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000),redirect:'error'});
  if(!r.ok)throw Error('LiveKit '+method+' failed ('+r.status+').');
  return r.json();
}
const hex=()=>crypto.randomBytes(16).toString('hex');
const nameOf=v=>String(v||'').trim().replace(/[\x00-\x1f\x7f]/g,'').slice(0,40);
function lesson(body){
  const minutes=Number(body.minutes),level=String(body.level||''),module=String(body.module||''),topic=String(body.topic||'').trim().slice(0,120);
  if(![10,20,40,60].includes(minutes)||!plans.levels.includes(level)||!plans.modules.some(x=>x.id===module&&x.language==='en'))throw Error('Choose a valid English curriculum topic, level and duration.');
  const p=plans.teacherPlan(module,level,topic,minutes,'module');
  if(!p||!p.brief)throw Error('Lesson plan is unavailable.');
  return {topic:p.title,level,minutes,module,objective:p.objective,brief:p.brief,stages:String(p.brief).split('\n').filter(l=>/^\d+–\d+ min/.test(l))};
}
function studentEmails(value){
  if(value===undefined||value==='')return [];
  if(typeof value!=='string'||value.length>900)throw Error('Enter 1–3 student email addresses.');
  const emails=value.split(/[,;\s]+/).map(e=>e.trim()).filter(Boolean);
  if(emails.length>3||new Set(emails.map(e=>e.toLowerCase())).size!==emails.length||emails.some(e=>e.length>254||!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(e)))throw Error('Enter 1–3 distinct valid student email addresses, separated by commas or new lines.');
  return emails;
}
function smtpConfig(){
  const {SMTP_HOST,SMTP_PORT,SMTP_USER,SMTP_PASSWORD}=process.env;
  if(!SMTP_HOST||!SMTP_USER||!SMTP_PASSWORD||!['465','587'].includes(SMTP_PORT))return null;
  return {host:SMTP_HOST,port:Number(SMTP_PORT),secure:SMTP_PORT==='465',requireTLS:SMTP_PORT==='587',auth:{user:SMTP_USER,pass:SMTP_PASSWORD},connectionTimeout:8000,greetingTimeout:8000,socketTimeout:10000,tls:{minVersion:'TLSv1.2'}};
}
async function sendLabInvites(transport,sender,emails,invites,domain,p){
  return await Promise.all(emails.map(async(email,i)=>{
    const link='https://'+domain+'/webilang-global/webilang-lukas-livekit-lab.html#invite='+encodeURIComponent(invites[i]);
    const msg={from:{name:'Lukas | Webilang AI Teacher',address:sender},to:email,subject:'Webilang group · '+p.topic.replace(/[\r\n]/g,' ') ,text:['Hi!','','Join Lukas and your classmates for a '+p.minutes+'-minute English lesson: '+p.topic,'','Join now (the room waits up to five minutes for the first student):',link,'','No Webilang account is required. Enter your display name and review AI consent. You can leave and return using this same private invitation while the lesson is active. Please do not share your link.','','Webilang'].join('\n'),disableFileAccess:true,disableUrlAccess:true};
    for(let attempt=0;attempt<2;attempt++){
      try{const r=await transport.sendMail(msg);return {email,accepted:(r.accepted||[]).length>0};}
      catch(e){const code=Number(e?.responseCode);if(attempt===0&&code>=400&&code<500){await new Promise(r=>setTimeout(r,500));continue;}console.error('Lab SMTP failure:',String(e?.code||'UNKNOWN'),code||0);return {email,accepted:false};}
    }
    return {email,accepted:false};
  }));
}
module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
  const c=config();
  if(req.method==='GET'){
    if(req.query?.action==='preview'){
      try{return res.status(200).json({plan:lesson(req.query)});}
      catch(e){return res.status(400).json({error:e.message});}
    }
    const modules=plans.modules.filter(m=>m.language==='en').map(({id,title})=>({id,title}));
    return res.status(200).json({configured:!!c,agent:AGENT,engines:engines(),modules});
  }
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
  if(!c)return res.status(503).json({error:'LiveKit Lab is not enabled. The teacher must configure the LiveKit project and deploy the agent worker.'});
  const b=req.body||{};
  try{
    if(b.action==='create'){
      if(!await teacher(req))return res.status(403).json({error:'Sign in to your verified Webilang teacher account.'});
      let p,engine;try{p=lesson(b);engine=voiceEngine(b.engine);}catch(e){return res.status(400).json({error:e.message});}
      let emails;try{emails=studentEmails(b.emails);}catch(e){return res.status(400).json({error:e.message});}
      const count=emails.length||Number(b.students);
      const smtp=emails.length?smtpConfig():null;
      const branchDomain=process.env.VERCEL_BRANCH_URL||'webilang-git-lukas-universal-lessons-webilang.vercel.app';
      const domain=process.env.VERCEL_GIT_COMMIT_REF==='lukas-universal-lessons'||branchDomain==='webilang-git-lukas-universal-lessons-webilang.vercel.app'?'webilang-lab.vercel.app':branchDomain;
      if(emails.length&&(!smtp||!/^[-a-z0-9]+\.vercel\.app$/i.test(domain)))return res.status(503).json({error:'Email is not configured in this deployment. Remove the email addresses to create manual links instead.'});
      const transport=smtp?require('nodemailer').createTransport(smtp):null;
      if(!Number.isInteger(count)||count<1||count>3)return res.status(400).json({error:'Choose 1–3 test learners.'});
      const room=PREFIX+hex(),expiresAt=Date.now()+(p.minutes+5)*60000;
      const metadata={v:1,room,phase:'waiting',topic:p.topic,minutes:p.minutes,expiresAt,engine};
      await rpc(c,'RoomService','CreateRoom',{name:room,empty_timeout:300,departure_timeout:300,max_participants:count+3,metadata:JSON.stringify(metadata)},{roomCreate:true});
      try{
        await rpc(c,'AgentDispatchService','CreateDispatch',{agent_name:AGENT,room,metadata:JSON.stringify({...p,...metadata})},{roomAdmin:true,room});
      }catch(e){await rpc(c,'RoomService','DeleteRoom',{room},{roomCreate:true}).catch(()=>{});throw e;}
      const make=role=>invite(c,{v:1,room,id:role+'-'+hex(),exp:expiresAt});
      const invites=Array.from({length:count},()=>make('learner'));
      const emailResults=transport?await sendLabInvites(transport,smtp.auth.user,emails,invites,domain,p):[];
      return res.status(200).json({room,plan:p,expiresAt,invites,supervisor:make('supervisor'),emailResults});
    }
    if(b.action==='join'||b.action==='inspect'){
      const claim=unpack(c,b.invite),name=nameOf(b.name);
      if(!claim||(b.action==='join'&&(!name||b.consent!==true)))return res.status(403).json({error:'A valid invitation, display name and AI consent are required.'});
      const listed=await rpc(c,'RoomService','ListRooms',{names:[claim.room]},{roomList:true});
      const room=(listed.rooms||[]).find(x=>x.name===claim.room);
      if(!room)return res.status(410).json({error:'This lab classroom has closed.'});
      let meta;try{meta=JSON.parse(room.metadata);}catch{}
      if(!meta||meta.v!==1||meta.room!==claim.room||meta.phase==='ended'||meta.expiresAt<=Date.now())return res.status(410).json({error:'This lab classroom has closed.'});
      const engine=meta.engine||'openai';
      if(b.action==='inspect')return res.status(200).json({engine});
      if((engine!=='openai'||b.engine!==undefined)&&b.engine!==engine)return res.status(409).json({error:'Voice engine changed; reload and review consent.'});
      const token=jwt(c,{roomJoin:true,room:claim.room,canPublish:true,canSubscribe:true,canPublishData:true,canUpdateOwnMetadata:false},claim.id,name,60);
      return res.status(200).json({url:c.url,token,topic:meta.topic,role:claim.id.startsWith('learner-')?'learner':'supervisor'});
    }
    return res.status(400).json({error:'Unknown action'});
  }catch(e){console.error('LiveKit lab:',e.message);return res.status(502).json({error:'LiveKit Lab service could not complete the request. Check configuration and worker logs.'});}
};
module.exports._test={config,jwt,invite,unpack,lesson,voiceEngine,studentEmails,sendLabInvites};
