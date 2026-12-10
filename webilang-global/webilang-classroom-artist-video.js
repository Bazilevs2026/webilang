// Gentle photo motion or an optional real silent video loop. No facial pixel warping.
// Video stays in the teacher browser and is published as the disclosed artist track.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export async function createArtistVideo(isSpeaking,role,getSpeechEnergy){
 const canvas=document.createElement('canvas');canvas.width=640;canvas.height=360;
 const c=canvas.getContext('2d',{alpha:false});if(!c||!canvas.captureStream)throw Error('Portrait video unsupported');
 let photo=null,stream=null,frame=0,disposed=false,last=-Infinity,energy=0,previousActive=null,start=null,video=null,videoURL='',motionState='portrait-motion';
 const name=String(role.name||'Artist').slice(0,90);
 if(typeof role.portrait==='string'&&role.portrait.length<=350000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(role.portrait)){
  try{const img=new Image();img.src=role.portrait;await img.decode();if(img.naturalWidth&&img.naturalHeight)photo=img;}catch{}
 }
 // A real short listening clip provides genuine blinking and facial expressions.
 // It is optional and its audio is never played or connected to the room.
 function clearVideo(){if(video){try{video.pause();video.removeAttribute('src');video.load();}catch{}video=null;}if(videoURL){URL.revokeObjectURL(videoURL);videoURL='';}}
 if(role.motionClip instanceof Blob&&role.motionClip.size<=25*1024*1024&&/^video\/(mp4|webm|quicktime)$/.test(role.motionClip.type)){
  try{
   video=document.createElement('video');video.muted=true;video.defaultMuted=true;video.loop=true;video.playsInline=true;video.preload='auto';
   videoURL=URL.createObjectURL(role.motionClip);video.src=videoURL;
   let timer;try{await Promise.race([video.play(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Clip load timed out')),6000);})]);}finally{clearTimeout(timer);}
   if(!video.videoWidth||!video.videoHeight||!Number.isFinite(video.duration)||video.duration<2||video.duration>30)throw Error('Use a 2–30 second video.');
   motionState='video-loop';
  }catch{clearVideo();motionState='clip-fallback';}
 }
 const background=document.createElement('canvas');background.width=640;background.height=300;
 const b=background.getContext('2d',{alpha:false});if(!b)throw Error('Portrait background unavailable');
 b.fillStyle='#203b31';b.fillRect(0,0,640,300);
 if(photo){
  const scale=Math.min(640/photo.naturalWidth,300/photo.naturalHeight),w=photo.naturalWidth*scale,h=photo.naturalHeight*scale;
  b.drawImage(photo,(640-w)/2,(300-h)/2,w,h);
 }else{
  b.fillStyle='#375b49';b.beginPath();b.arc(320,135,80,0,Math.PI*2);b.fill();
  b.fillStyle='#ecf2e9';b.font='bold 56px system-ui';b.textAlign='center';b.fillText(name.trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase(),320,154);
 }
 function draw(now=0){
  if(disposed)return;
  if(start===null)start=now;const t=now-start;
  const active=!!isSpeaking();
  if(now-last>=50||active!==previousActive){
   const dt=Number.isFinite(last)?clamp(now-last,16,150):50;last=now;
   let target=0;
   if(active){try{const e=getSpeechEnergy?.();target=Number.isFinite(e)?clamp(e,0,1):0;}catch{}}
   energy=active?energy+(target-energy)*(1-Math.exp(-dt/100)):0;
   // Keep the entire face intact; no fake eyelids, mouth stretching or random bobbing.
   if(video&&video.readyState>=2&&video.videoWidth){
    c.fillStyle='#203b31';c.fillRect(0,0,640,300);
    const scale=Math.min(640/video.videoWidth,300/video.videoHeight),w=video.videoWidth*scale,h=video.videoHeight*scale;
    c.drawImage(video,(640-w)/2,(300-h)/2,w,h);
   }else if(photo){
    c.fillStyle='#203b31';c.fillRect(0,0,640,300);
    const scale=Math.min(636/photo.naturalWidth,296/photo.naturalHeight)*(1+.004*Math.sin(t/2400)+.004*energy),w=photo.naturalWidth*scale,h=photo.naturalHeight*scale;
    c.drawImage(photo,(640-w)/2+.7*Math.sin(t/2700),(300-h)/2+.7*Math.sin(t/2300),w,h);
   }else if(previousActive===null)c.drawImage(background,0,0);
   c.fillStyle='#172d25';c.fillRect(0,300,640,60);
   c.textAlign='left';c.fillStyle='#fff';c.font='bold 20px system-ui';c.fillText(name,16,324,608);
   c.fillStyle='#c8dcca';c.font='14px system-ui';c.fillText('AI educational simulation · '+(active?'Speaking':'Ready'),16,347);
   if(active){c.fillStyle='#b8d7a2';for(let i=0;i<5;i++){const height=3+16*energy*(.65+.35*Math.abs(Math.sin(now/130+i)));c.fillRect(588+i*7,337-height/2,4,height);}}
   previousActive=active;
  }
  frame=requestAnimationFrame(draw);
 }
 function dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(frame);for(const t of stream?.getTracks()||[])t.stop();clearVideo();photo=null;}
 try{draw();stream=canvas.captureStream(20);const track=stream.getVideoTracks()[0];if(!track)throw Error('No portrait track');return {track,dispose,animationState:()=>motionState};}catch(e){dispose();throw e;}
}
