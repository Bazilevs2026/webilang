// Natural portrait fallback: preserve the original photograph without artificial
// facial warping, blinking, zoom, or head drift. Only the speech indicator moves.
// A future neural renderer can replace the visual track without changing the voice.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
// Reuse the bundled Ask Kostya studio reference, not a new identity or paid session.
export async function loadKostyaStudioPhoto(){const r=await fetch('/avatar-lab/kostya-studio-photo.css?v=2',{signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('Kostya studio photo unavailable');const css=await r.text();const m=css.match(/data:image\/webp;base64,[A-Za-z0-9+/=]+/);if(!m||m[0].length>2000000)throw Error('Kostya studio photo missing');return m[0];}
export async function createArtistVideo(isSpeaking,role,getSpeechEnergy){
 const canvas=document.createElement('canvas');canvas.width=640;canvas.height=360;
 const c=canvas.getContext('2d',{alpha:false});if(!c||!canvas.captureStream)throw Error('Portrait video unsupported');
 let photo=null,stream=null,frame=0,disposed=false,last=-Infinity,energy=0,previousActive=null;
 const name=String(role.name||'Artist').slice(0,90);
 if(typeof role.portrait==='string'&&((role.portrait.length<=350000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(role.portrait))||(role.studioPhoto===true&&role.useKostya===true&&role.portrait.length<=2000000&&/^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(role.portrait)))){
  try{const img=new Image();img.src=role.portrait;await img.decode();if(img.naturalWidth&&img.naturalHeight)photo=img;}catch{}
 }
 if(role.studioPhoto===true&&!photo)throw Error('Kostya studio photo could not be decoded');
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
  const active=!!isSpeaking();
  if(now-last>=50||active!==previousActive){
   const dt=Number.isFinite(last)?clamp(now-last,16,150):50;last=now;
   let target=0;
   if(active){try{const e=getSpeechEnergy?.();target=Number.isFinite(e)?clamp(e,0,1):0;}catch{}}
   energy=active?energy+(target-energy)*(1-Math.exp(-dt/100)):0;
   // The image pixels never move, so a fixed smile or side-facing photograph
   // cannot be distorted by the volume of the voice.
   if(previousActive===null)c.drawImage(background,0,0);
   c.fillStyle='#172d25';c.fillRect(0,300,640,60);
   c.textAlign='left';c.fillStyle='#fff';c.font='bold 20px system-ui';c.fillText(name,16,324,608);
   c.fillStyle='#c8dcca';c.font='14px system-ui';c.fillText('AI educational simulation · '+(active?'Speaking':'Ready'),16,347);
   if(active){c.fillStyle='#b8d7a2';for(let i=0;i<5;i++){const height=3+16*energy*(.65+.35*Math.abs(Math.sin(now/130+i)));c.fillRect(588+i*7,337-height/2,4,height);}}
   previousActive=active;
  }
  frame=requestAnimationFrame(draw);
 }
 function dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(frame);for(const t of stream?.getTracks()||[])t.stop();photo=null;}
 try{draw();stream=canvas.captureStream(20);const track=stream.getVideoTracks()[0];if(!track)throw Error('No portrait track');return {track,dispose,animationState:()=>'natural-portrait'};}catch(e){dispose();throw e;}
}
