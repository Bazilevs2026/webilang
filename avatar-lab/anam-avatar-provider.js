// Managed provider adapter for AvatarEngine. Only explicit tutor audio is sent; no microphone.
let sdkPromise;
export function preloadAnamSDK(){return sdkPromise||(sdkPromise=import('https://esm.sh/@anam-ai/js-sdk@4.29.1').catch(e=>{sdkPromise=null;throw e;}));}
export class AnamAvatarProvider {
 constructor({getToken,video,onClosed=()=>{}}){this.getToken=getToken;this.video=video;this.onClosed=onClosed;this.client=null;this.input=null;this.rate=0;this.closed=false;this.abort=null;this.signal=null;}
 async connect({signal}){
  this.signal=signal;this.abort=()=>{void this.disconnect();};signal.addEventListener('abort',this.abort,{once:true});
  const check=()=>{if(signal.aborted||this.closed)throw Error('Cancelled');};
  const [{createClient,AnamEvent},token]=await Promise.all([preloadAnamSDK(),this.getToken(signal)]);check();
  this.client=createClient(token,{disableInputAudio:true,retry:{maxAttempts:1}});
  this.client.addListener(AnamEvent.CONNECTION_CLOSED,()=>{if(!this.closed){this.closed=true;this.onClosed();}});
  await this.client.streamToVideoElement(this.video.id);check();
  for(let i=0;i<50;i++){check();const stream=this.video.srcObject;if(stream?.getVideoTracks?.().some(t=>t.readyState==='live'))return stream;await new Promise(r=>setTimeout(r,100));}
  throw Error('No live video received.');
 }
 sendAudio(frame){
  if(this.closed||!this.client)return;
  if(!(frame.pcm instanceof Int16Array)||frame.channels!==1||frame.format!=='pcm_s16le')throw Error('Invalid tutor audio');
  if(this.rate!==frame.sampleRate||!this.input){this.finish();this.rate=frame.sampleRate;this.input=this.client.createAgentAudioInputStream({encoding:'pcm_s16le',sampleRate:this.rate,channels:1});}
  const bytes=new Uint8Array(frame.pcm.length*2),view=new DataView(bytes.buffer);for(let i=0;i<frame.pcm.length;i++)view.setInt16(i*2,frame.pcm[i],true);
  this.input.sendAudioChunk(bytes);
 }
 finish(){if(this.input){this.input.endSequence();this.input=null;this.rate=0;}}
 interrupt(){if(this.closed)return;try{this.client?.interruptPersona();}finally{this.finish();}}
 async disconnect(){this.closed=true;this.signal?.removeEventListener('abort',this.abort);const c=this.client;this.client=null;this.input=null;this.rate=0;try{await c?.stopStreaming();}catch{}this.video.srcObject=null;}
}
