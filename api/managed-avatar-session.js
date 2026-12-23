// Public, budgeted Ask Kostya sessions; standalone benchmark remains administrator-only.
import {createHash} from 'node:crypto';
function allowedOrigin(req){
 const origins=new Set(['https://webilang.vercel.app','https://webilang-git-test-qwen-webilang.vercel.app','https://webilang-lab.vercel.app',process.env.WEBILANG_ALLOWED_ORIGIN,...[process.env.VERCEL_URL,process.env.VERCEL_BRANCH_URL].filter(Boolean).map(v=>'https://'+v)].filter(Boolean));
 return origins.has(String(req.headers.origin||''));
}
async function reservePublicSession(req){
 const url=process.env.KV_REST_API_URL||process.env.UPSTASH_REDIS_REST_URL;
 const token=process.env.KV_REST_API_TOKEN||process.env.UPSTASH_REDIS_REST_TOKEN;
 if(!url||!token)throw Error('Missing quota storage');
 const now=new Date();
 const month=now.toISOString().slice(0,7);
 const ttl=Math.ceil((Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1)-Date.now())/1000)+3600;
 const ip=String(req.headers['x-vercel-forwarded-for']||'unknown').split(',')[0].trim();
 const id=createHash('sha256').update(ip).digest('hex').slice(0,32);
 const configured=Number(process.env.ANAM_PUBLIC_MONTHLY_LIMIT_MINUTES||240);
 const limit=Number.isFinite(configured)?Math.max(0,Math.min(144000,Math.floor(configured)))*60:14400;
 const script="local used=tonumber(redis.call('GET',KEYS[1]) or '0'); local n=tonumber(redis.call('GET',KEYS[2]) or '0'); if used+180>tonumber(ARGV[1]) then return 0 end; if n>=6 then return -1 end; redis.call('INCRBY',KEYS[1],180); redis.call('EXPIRE',KEYS[1],ARGV[2]); redis.call('INCR',KEYS[2]); if n==0 then redis.call('EXPIRE',KEYS[2],3600) end; return 1";
 const response=await fetch(url.replace(/\/$/,'') ,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(['EVAL',script,2,'webilang:anam:public:month:'+month,'webilang:anam:public:ip:'+id,limit,ttl]),signal:AbortSignal.timeout(6000)});
 const data=await response.json();if(!response.ok||data.error||![0,-1,1].includes(data.result))throw Error('Quota storage unavailable');
 return data.result;
}
const URL='https://molfznxvxuhuaklyfmmc.supabase.co';
const KEY='sb_publishable_m4NmBJBx8Lnibu69Vwd1mQ_C5iPw0bI';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'GET or POST required'});
 const publicKostya=req.query?.purpose==='ask-kostya';
 if(publicKostya&&req.method==='POST'&&!allowedOrigin(req))return res.status(403).json({error:'Open Ask Kostya on Webilang.'});
 try{
 if(!publicKostya){
 const auth=String(req.headers.authorization||'');
 if(!/^Bearer [A-Za-z0-9._-]{20,8192}$/i.test(auth))return res.status(401).json({error:'Sign in to your Webilang administrator account.'});
 const headers={apikey:KEY,Authorization:auth,Accept:'application/json'};
  const u=await fetch(URL+'/auth/v1/user',{headers,signal:AbortSignal.timeout(6000)});
  if(!u.ok)return res.status(u.status===401||u.status===403?401:503).json({error:'Cannot verify Webilang sign-in.'});
  const user=await u.json();if(!uuid.test(user.id||''))return res.status(401).json({error:'Invalid session.'});
  const p=await fetch(URL+'/rest/v1/webilang_admins?select=user_id&user_id=eq.'+encodeURIComponent(user.id)+'&limit=1',{headers,signal:AbortSignal.timeout(6000)});
  if(!p.ok)return res.status(p.status===403?403:503).json({error:'Cannot verify administrator access.'});
  const rows=await p.json();if(!Array.isArray(rows)||!rows.some(x=>x.user_id===user.id))return res.status(403).json({error:'Administrator only.'});
 }
  const key=process.env.ANAM_API_KEY,avatarId=process.env.ANAM_AVATAR_ID;
  if(process.env.ANAM_PILOT_ENABLED!=='1'||!key||!uuid.test(avatarId||''))return res.status(503).json({error:'Anam pilot is not configured. Add ANAM_API_KEY, ANAM_AVATAR_ID and ANAM_PILOT_ENABLED=1 in Vercel Preview settings.'});
  // Read only the configured avatar's landscape poster, without minting a session.
  if(req.method==='GET'){
   const avatar=await fetch('https://api.anam.ai/v1/avatars/'+encodeURIComponent(avatarId),{headers:{Authorization:'Bearer '+key,Accept:'application/json'},signal:AbortSignal.timeout(8000)});
   if(!avatar.ok)return res.status(502).json({error:'Avatar portrait unavailable.'});
   const payload=await avatar.json();const data=payload.data||payload;
   const imageUrl=data.landscapeImageUrl||data.imageUrl;
   if(typeof imageUrl!=='string'||!imageUrl.startsWith('https://'))return res.status(404).json({error:'Avatar portrait unavailable.'});
   if(publicKostya)res.setHeader('Cache-Control','public, s-maxage=300, stale-while-revalidate=600');
   return res.status(200).json({imageUrl});
  }
  if(publicKostya){const quota=await reservePublicSession(req);if(quota!==1)return res.status(429).json({error:quota===0?'Realistic video allowance reached. Continue with 3D Kostya.':'Too many video sessions. Continue with 3D Kostya.'});}
  const maxSeconds=publicKostya?180:90;
  const r=await fetch('https://api.anam.ai/v1/auth/session-token',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({clientLabel:publicKostya?'Webilang Ask Kostya':'Webilang private avatar benchmark',maxSessions:1,expiresInSeconds:120,personaConfig:{avatarId,avatarModel:'cara-4.1-express',enableAudioPassthrough:true,maxSessionLengthSeconds:maxSeconds},sessionOptions:{dataRetention:{recording:false,transcripts:false},showAIAvatarDisclosure:true}}),signal:AbortSignal.timeout(12000)});
  if(!r.ok)return res.status(502).json({error:'Anam declined the session (HTTP '+r.status+'). Check avatar ID, API permissions and free quota.'});
  const d=await r.json();if(typeof d.sessionToken!=='string'||!d.sessionToken)return res.status(502).json({error:'Anam returned no session token.'});
  return res.status(200).json({sessionToken:d.sessionToken,maxSeconds});
 }catch{return res.status(503).json({error:'Avatar session service unavailable. No automatic retry.'});}
}
