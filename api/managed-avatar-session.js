// Private, explicitly enabled Anam pilot. Only an authenticated Webilang administrator may mint a bounded token.
const URL='https://molfznxvxuhuaklyfmmc.supabase.co';
const KEY='sb_publishable_m4NmBJBx8Lnibu69Vwd1mQ_C5iPw0bI';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'GET or POST required'});
 const auth=String(req.headers.authorization||'');
 if(!/^Bearer [A-Za-z0-9._-]{20,8192}$/i.test(auth))return res.status(401).json({error:'Sign in to your Webilang administrator account.'});
 const headers={apikey:KEY,Authorization:auth,Accept:'application/json'};
 try{
  const u=await fetch(URL+'/auth/v1/user',{headers,signal:AbortSignal.timeout(6000)});
  if(!u.ok)return res.status(u.status===401||u.status===403?401:503).json({error:'Cannot verify Webilang sign-in.'});
  const user=await u.json();if(!uuid.test(user.id||''))return res.status(401).json({error:'Invalid session.'});
  const p=await fetch(URL+'/rest/v1/webilang_admins?select=user_id&user_id=eq.'+encodeURIComponent(user.id)+'&limit=1',{headers,signal:AbortSignal.timeout(6000)});
  if(!p.ok)return res.status(p.status===403?403:503).json({error:'Cannot verify administrator access.'});
  const rows=await p.json();if(!Array.isArray(rows)||!rows.some(x=>x.user_id===user.id))return res.status(403).json({error:'Administrator only.'});
  const key=process.env.ANAM_API_KEY,avatarId=process.env.ANAM_AVATAR_ID;
  if(process.env.ANAM_PILOT_ENABLED!=='1'||!key||!uuid.test(avatarId||''))return res.status(503).json({error:'Anam pilot is not configured. Add ANAM_API_KEY, ANAM_AVATAR_ID and ANAM_PILOT_ENABLED=1 in Vercel Preview settings.'});
  // Read only the configured avatar's landscape poster, without minting a session.
  if(req.method==='GET'){
   const avatar=await fetch('https://api.anam.ai/v1/avatars/'+encodeURIComponent(avatarId),{headers:{Authorization:'Bearer '+key,Accept:'application/json'},signal:AbortSignal.timeout(8000)});
   if(!avatar.ok)return res.status(502).json({error:'Avatar portrait unavailable.'});
   const payload=await avatar.json();const data=payload.data||payload;
   const imageUrl=data.landscapeImageUrl||data.imageUrl;
   if(typeof imageUrl!=='string'||!imageUrl.startsWith('https://'))return res.status(404).json({error:'Avatar portrait unavailable.'});
   return res.status(200).json({imageUrl});
  }
  const maxSeconds=req.query?.purpose==='ask-kostya'?180:90;
  const r=await fetch('https://api.anam.ai/v1/auth/session-token',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({clientLabel:'Webilang private avatar benchmark',maxSessions:1,expiresInSeconds:120,personaConfig:{avatarId,avatarModel:'cara-4.1-express',enableAudioPassthrough:true,maxSessionLengthSeconds:maxSeconds},sessionOptions:{dataRetention:{recording:false,transcripts:false},showAIAvatarDisclosure:true}}),signal:AbortSignal.timeout(12000)});
  if(!r.ok)return res.status(502).json({error:'Anam declined the session (HTTP '+r.status+'). Check avatar ID, API permissions and free quota.'});
  const d=await r.json();if(typeof d.sessionToken!=='string'||!d.sessionToken)return res.status(502).json({error:'Anam returned no session token.'});
  return res.status(200).json({sessionToken:d.sessionToken,maxSeconds});
 }catch{return res.status(503).json({error:'Avatar session service unavailable. No automatic retry.'});}
}
