// Live Qwen -> Anam adapter. The existing AudioBridge supplies remote tutor PCM only.
import {AnamAvatarProvider,preloadAnamSDK} from './anam-avatar-provider.js?v=2';
export {preloadAnamSDK};
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from '/student-memory/config.js';
let auth;
function getAuth(){return auth||(auth=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY));}
export async function getAnamPilotToken(signal,{compact=false}={}){
 let headers={};if(!compact){const {data}=await getAuth().auth.getSession();if(!data.session?.access_token)throw Error('Sign in to your Webilang administrator account.');headers.Authorization='Bearer '+data.session.access_token;}
 const r=await fetch('/api/managed-avatar-session'+(compact?'?purpose=ask-kostya':''),{method:'POST',headers,signal,cache:'no-store'});
 const d=await r.json();if(!r.ok||!d.sessionToken)throw Error(d.error||'Anam session unavailable.');
 return d.sessionToken;
}
export async function getAnamPilotPoster({compact=false}={}){
 let headers={},identity='public';if(!compact){const {data}=await getAuth().auth.getSession();if(!data.session?.access_token)return null;headers.Authorization='Bearer '+data.session.access_token;identity=data.session.user.id;}
 const key='wl.anam.poster.'+identity;
 try{const saved=JSON.parse(sessionStorage.getItem(key)||'null');if(saved?.url?.startsWith('https://')&&Date.now()-saved.at<3600000)return saved.url;}catch{}
 const r=await fetch('/api/managed-avatar-session'+(compact?'?purpose=ask-kostya':''),{method:'GET',headers,cache:compact?'default':'no-store'});
 if(!r.ok)return null;
 const d=await r.json();const url=typeof d.imageUrl==='string'&&d.imageUrl.startsWith('https://')?d.imageUrl:null;if(url)try{sessionStorage.setItem(key,JSON.stringify({url,at:Date.now()}));}catch{}return url;
}
export async function isAnamAdmin(){
 try{const a=getAuth();const {data:{user}}=await a.auth.getUser();if(!user)return false;const {data,error}=await a.from('webilang_admins').select('user_id').eq('user_id',user.id).maybeSingle();return !error&&!!data;}catch{return false;}
}
// A bounded speech gate preserves 40 ms of preroll, avoids continuous idle PCM,
// and closes a sequence after 600 ms of silence. Qwen's response.done can arrive
// before WebRTC audio has played, so it is not used as the audio boundary.
export class LiveAnamProvider extends AnamAvatarProvider {
 constructor(options){super(options);this.onFault=options.onFault||(()=>{});this.hold=false;this.pre=[];this.talking=false;this.quiet=0;this.failed=false;this.buffer=[];this.sentSeconds=0;this.onProgress=options.onProgress||(()=>{});}
 async connect(options){
  const stream=await super.connect(options);
  for(let i=0;i<30;i++){if(options.signal.aborted||this.closed)throw Error('Cancelled');if(stream.getAudioTracks().some(t=>t.readyState==='live'))return stream;await new Promise(r=>setTimeout(r,100));}
  throw Error('Anam audio track unavailable.');
 }
 sendAudio(frame){
  if(this.closed||this.failed)return;
  try{
   if(frame.sampleRate<16000||frame.sampleRate>48000)throw Error('Unsupported live audio sample rate');
   let energy=0;for(const x of frame.pcm)energy+=(x/32768)**2;
   const voiced=Math.sqrt(energy/frame.pcm.length)>=.003;
   const ms=frame.pcm.length*1000/frame.sampleRate;
   if(!this.talking){
    if(!voiced){this.pre.push(frame);while(this.pre.length>2)this.pre.shift();return;}
    this.talking=true;this.quiet=0;const frames=this.pre;this.pre=[];for(const f of frames)this.enqueue(f);
   }
   this.enqueue(frame);this.quiet=voiced?0:this.quiet+ms;
   if(this.quiet>=600){this.flush();this.finish();this.talking=false;this.quiet=0;}
  }catch(e){this.failed=true;this.onFault(e?.message||'Live audio transfer failed.');}
 }
 enqueue(frame){const n=Math.round(frame.pcm.length*24000/frame.sampleRate);for(let i=0;i<n;i++){const j=i*frame.sampleRate/24000,k=Math.floor(j),r=j-k;this.buffer.push(Math.round(frame.pcm[k]*(1-r)+(frame.pcm[Math.min(k+1,frame.pcm.length-1)]||0)*r));}while(this.buffer.length>=960)this.flush(960);}
 flush(n=this.buffer.length){if(!n)return;const pcm=Int16Array.from(this.buffer.splice(0,n));super.sendAudio({pcm,channels:1,format:'pcm_s16le',sampleRate:24000});this.sentSeconds+=pcm.length/24000;this.onProgress(this.sentSeconds);}
 setListening(value){this.hold=!!value;}
 interrupt(){this.pre=[];this.buffer=[];this.talking=false;this.quiet=0;try{const result=this.client?.interruptPersona?.();Promise.resolve(result).catch(()=>{});this.finish();}catch(e){if(!this.closed&&!this.failed){this.failed=true;this.onFault(e?.message||'Avatar interruption failed.');}}}
 async disconnect(){this.pre=[];this.buffer=[];this.hold=true;this.talking=false;await super.disconnect();}
}
