// Lukas pilot: Simli is only the audiovisual renderer, never receives learner microphone or screen.
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function pcm16(buffer){
 const n=Math.ceil(buffer.duration*16000),bytes=new Uint8Array(n*2),view=new DataView(bytes.buffer);
 const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
 for(let i=0;i<n;i++){const pos=i*buffer.sampleRate/16000,j=Math.floor(pos),r=pos-j;let x=0;for(const c of channels)x+=(c[j]||0)*(1-r)+(c[Math.min(j+1,c.length-1)]||0)*r;x=Math.max(-1,Math.min(1,x/channels.length));view.setInt16(i*2,Math.round(x*(x<0?32768:32767)),true);}
 return bytes;
}
export async function connectLukas({getToken,context,destination,signal,group=false,onLost=()=>{}}){
 let client=null,remote=null,gate=null,track=null,closed=false,turn=null,deadline=0,connectionTimer=0,connectionReject=null,meter=null,meterTimer=0,outputListeners=new Set();
 const video=document.createElement('video'),audio=document.createElement('audio');
 // These elements are SDK media anchors, not audible players. LiveKit can
 // reapply volume/mute on attachment or autoplay recovery. Lock only these
 // two elements to silence; the independent remote track feeds RealtimeKit.
 const mutedProp=Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype,'muted');
 const volumeProp=Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype,'volume');
 function silence(e){try{e.defaultMuted=true;mutedProp.set.call(e,true);volumeProp.set.call(e,0);}catch{e.muted=true;e.volume=0;}}
 for(const e of [video,audio]){
  e.autoplay=true;e.setAttribute('muted','');silence(e);
  // Keep the native getters truthful, but disregard requests to unmute or
  // raise volume on an internal anchor. This does not mute its MediaStreamTrack.
  try{
   Object.defineProperty(e,'muted',{configurable:true,get(){return mutedProp.get.call(this)},set(){mutedProp.set.call(this,true)}});
   Object.defineProperty(e,'volume',{configurable:true,get(){return volumeProp.get.call(this)},set(){volumeProp.set.call(this,0)}});
  }catch{}
  e.addEventListener('volumechange',()=>silence(e));e.addEventListener('play',()=>silence(e));e.addEventListener('loadedmetadata',()=>silence(e));
  e.style.cssText=group?'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.001;pointer-events:none':'position:fixed;left:-10000px;top:0;width:2px;height:2px;pointer-events:none';e.setAttribute('aria-hidden','true');document.body.append(e);
 }
 video.playsInline=true;
 function dispose(){if(closed)return;closed=true;clearTimeout(deadline);clearTimeout(connectionTimer);clearInterval(meterTimer);outputListeners.clear();try{meter?.disconnect()}catch{}connectionReject?.(Error('Simli connection cancelled'));connectionReject=null;signal?.removeEventListener('abort',dispose);window.removeEventListener('pagehide',dispose);turn?.stop();try{remote?.disconnect();gate?.disconnect()}catch{}try{track?.stop()}catch{}try{Promise.resolve(client?.stop()).catch(()=>{})}catch{}for(const e of [video,audio]){e.pause();e.srcObject=null;e.remove();}}
 function lost(reason){if(closed)return;dispose();onLost(reason);}
 if(signal?.aborted){dispose();throw Error('Cancelled');}
 signal?.addEventListener('abort',dispose,{once:true});window.addEventListener('pagehide',dispose,{once:true});
 try{
  const {SimliClient,LogLevel}=await import('https://esm.sh/simli-client@3.2.0');
  if(closed)throw Error('Cancelled');
  const data=await getToken(signal);if(closed)throw Error('Cancelled');
  client=new SimliClient(data.sessionToken,video,audio,null,LogLevel.ERROR,'livekit');
  client.on('stop',()=>lost('Simli session ended'));
  client.on('speaking',()=>{if(turn)turn.spoke=true;});
  client.on('silent',()=>{if(turn?.sentAll&&turn.spoke)turn.finish();});
  const timed=new Promise((_,reject)=>{connectionReject=reject;connectionTimer=setTimeout(()=>reject(Error('Simli connection timed out')),group?30000:20000);});
  await Promise.race([client.start(),timed]);clearTimeout(connectionTimer);connectionReject=null;
  for(let i=0;i<(group?100:30)&&!closed;i++){if(video.srcObject?.getVideoTracks?.().some(t=>t.readyState==='live')&&audio.srcObject?.getAudioTracks?.().some(t=>t.readyState==='live'))break;await delay(100);}
  if(closed)throw Error('Cancelled');
  const v=video.srcObject?.getVideoTracks?.().find(t=>t.readyState==='live'),a=audio.srcObject?.getAudioTracks?.().find(t=>t.readyState==='live');
  if(!v||!a)throw Error('Simli did not provide '+(!v&&!a?'video or audio':!v?'video':'audio')+' track');
  // Publish only the remote, synchronized audio; muted HTML elements avoid local duplication.
  silence(video);silence(audio);
  remote=context.createMediaStreamSource(new MediaStream([a]));gate=context.createGain();gate.gain.value=0;remote.connect(gate);gate.connect(destination);meter=context.createAnalyser();meter.fftSize=512;gate.connect(meter);const levels=new Float32Array(meter.fftSize);meterTimer=setInterval(()=>{if(closed)return;meter.getFloatTimeDomainData(levels);let power=0;for(const x of levels)power+=x*x;const rms=Math.sqrt(power/levels.length);for(const fn of outputListeners){try{fn(rms,performance.now());}catch{}}},20);
  track=v.clone();v.addEventListener('ended',()=>lost('Simli video ended'),{once:true});a.addEventListener('ended',()=>lost('Simli audio ended'),{once:true});
  const seconds=Math.max(1,Math.min(3600,Number(data.maxSeconds)||300)-3),expiresAt=Date.now()+seconds*1000;
  deadline=setTimeout(()=>lost('Simli video session finished'),seconds*1000);
  return {track,available:()=>!closed&&track.readyState==='live',remainingSeconds:()=>Math.max(0,Math.floor((expiresAt-Date.now())/1000)),dispose,observeAudio(fn){outputListeners.add(fn);return()=>outputListeners.delete(fn);},createStream(){
   if(closed)throw Error('Simli not connected');
   let stopped=false,ended=false,doneTimer=0;const speech={onended:null,spoke:false,sentAll:false,disconnect(){},
   start(){if(closed)throw Error('Simli not connected');turn?.stop();turn=speech;gate.gain.value=1;},
   push(bytes){if(stopped||ended||closed||turn!==speech)return false;if(!(bytes instanceof Uint8Array)||bytes.length<2||bytes.length>6400||bytes.length%2)throw Error('Invalid streaming PCM chunk');client.sendAudioData(bytes);return true;},
   end(){if(stopped||ended)return;ended=true;speech.sentAll=true;doneTimer=setTimeout(()=>speech.finish(),1800);},
   finish(){if(stopped)return;stopped=true;clearTimeout(doneTimer);if(turn===speech){turn=null;gate.gain.value=0;}speech.onended?.();},
   stop(){if(stopped)return;stopped=true;clearTimeout(doneTimer);if(turn===speech){turn=null;gate.gain.value=0;try{client?.ClearBuffer()}catch{}}}
   };return speech;
  },createSpeech(buffer){
   if(closed)throw Error('Simli not connected');
   const bytes=pcm16(buffer);let offset=0,timer=0,doneTimer=0,stopped=false;
   const speech={onended:null,spoke:false,sentAll:false,disconnect(){},finish(){if(stopped)return;stopped=true;clearTimeout(timer);clearTimeout(doneTimer);if(turn===speech){turn=null;gate.gain.value=0;}speech.onended?.();},stop(){if(stopped)return;stopped=true;clearTimeout(timer);clearTimeout(doneTimer);if(turn===speech){turn=null;gate.gain.value=0;try{client?.ClearBuffer()}catch{}}},start(){
    if(closed)throw Error('Simli not connected');turn?.stop();turn=speech;gate.gain.value=1;let sentAt=performance.now();
    const send=()=>{if(stopped||closed)return;try{const end=Math.min(bytes.length,offset+3200);client.sendAudioData(bytes.subarray(offset,end));offset=end;if(offset<bytes.length){timer=setTimeout(send,Math.max(0,sentAt+offset/32-performance.now()));}else{speech.sentAll=true;doneTimer=setTimeout(()=>{if(!speech.spoke){lost('No Simli speech confirmation');speech.onended?.();}else speech.finish();},5000);}}catch{lost('Simli audio transmission failed');speech.onended?.();}};
    send();
   }};return speech;
  }};
 }catch(e){dispose();throw e;}
}
