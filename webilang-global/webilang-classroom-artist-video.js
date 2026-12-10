// Local 2.5D portrait animation. No cloned voice, remote video generation or portrait upload.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
function faceRegions(points,w,h){
 if(!Array.isArray(points)||points.length<468||!w||!h)return null;
 const point=i=>({x:points[i]?.x*w,y:points[i]?.y*h});
 const box=ids=>{const a=ids.map(point);if(a.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))return null;const xs=a.map(p=>p.x),ys=a.map(p=>p.y);return {x:(Math.min(...xs)+Math.max(...xs))/2,y:(Math.min(...ys)+Math.max(...ys))/2,w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys)};};
 const left=box([33,133,159,145,160,144]),right=box([362,263,386,374,385,380]),mouth=box([61,291,0,17,13,14,39,269,84,314]);
 if(!left||!right||!mouth)return null;
 const dx=Math.abs(right.x-left.x),dy=Math.abs(right.y-left.y);
 if(dx<12||dy>dx*.42||mouth.y<(left.y+right.y)/2||Math.min(left.w,right.w)<5||mouth.w<10)return null;
 const region=(b,rx,ry)=>{const a={x:Math.round(b.x-rx),y:Math.round(b.y-ry),w:Math.round(rx*2),h:Math.round(ry*2),core:clamp(b.h/(ry*2),.12,.65)};return a.x>=0&&a.y>=0&&a.x+a.w<=w&&a.y+a.h<=h&&a.w>=10&&a.h>=8?a:null;};
 return {eyes:[region(left,left.w*.83,Math.max(left.h*1.6,left.w*.40)),region(right,right.w*.83,Math.max(right.h*1.6,right.w*.40))].filter(Boolean),mouth:region(mouth,mouth.w*.76,Math.max(mouth.h*1.55,mouth.w*.36))};
}
async function locateFace(photo){
 let detector;
 try{
  const {FilesetResolver,FaceLandmarker}=await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs');
  const files=await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
  detector=await FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',delegate:'CPU'},runningMode:'IMAGE',numFaces:2,minFaceDetectionConfidence:.5,minFacePresenceConfidence:.5,outputFaceBlendshapes:false});
  const result=detector.detect(photo);
  return result.faceLandmarks?.length===1?faceRegions(result.faceLandmarks[0],photo.naturalWidth,photo.naturalHeight):null;
 }catch{return null;}finally{try{detector?.close();}catch{}}
}
// Warp existing pixels only; no painted-on eyes, teeth or mouth. A feathered
// patch keeps the edges stationary. Ratio <1 compresses, >1 stretches.
function warpedPatch(photo,r,ratio,scratch,dst){
 if(!r||Math.abs(ratio-1)<.025)return;
 const {x,y,w,h,core}=r;const canvas=scratch.canvas,ctx=scratch.ctx;
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 ctx.clearRect(0,0,w,h);ctx.globalCompositeOperation='source-over';
 const sourceHalf=core/2,targetHalf=clamp(sourceHalf*ratio,.025,.44);
 const map=t=>{const sign=t<.5?-1:1,a=Math.abs(t-.5);return .5+sign*(a<=targetHalf?a*sourceHalf/targetHalf:sourceHalf+(a-targetHalf)*(.5-sourceHalf)/(.5-targetHalf));};
 for(let j=0;j<h;j++){const y0=clamp(map(j/h)*h,0,h-1),y1=clamp(map((j+1)/h)*h,y0+.01,h);ctx.drawImage(photo,x,y+y0,w,Math.max(.01,y1-y0),0,j,w,1);}
 ctx.globalCompositeOperation='destination-in';ctx.save();ctx.translate(w/2,h/2);ctx.scale(w/2,h/2);const fade=ctx.createRadialGradient(0,0,.50,0,0,1);fade.addColorStop(0,'rgba(0,0,0,1)');fade.addColorStop(.70,'rgba(0,0,0,1)');fade.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=fade;ctx.fillRect(-1,-1,2,2);ctx.restore();ctx.globalCompositeOperation='source-over';dst.drawImage(canvas,x,y);
}
export async function createArtistVideo(isSpeaking,role,getSpeechEnergy){
 const canvas=document.createElement('canvas');canvas.width=640;canvas.height=360;
 const c=canvas.getContext('2d',{alpha:false});if(!c||!canvas.captureStream)throw Error('Portrait video unsupported');
 let photo=null,stream=null,frame=0,disposed=false,last=-Infinity,start=null,regions=null,faceState='idle',mouth=0,blinkAt=3600;
 const name=String(role.name||'Artist').slice(0,90);
 const scratchCanvas=document.createElement('canvas'),scratch={canvas:scratchCanvas,ctx:scratchCanvas.getContext('2d')};
 if(typeof role.portrait==='string'&&role.portrait.length<=350000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(role.portrait)){
  try{const img=new Image();img.src=role.portrait;await img.decode();if(img.naturalWidth&&img.naturalHeight)photo=img;}catch{}
 }
 if(photo&&scratch.ctx){faceState='loading';// Never delay the published video for model loading.
  void locateFace(photo).then(r=>{if(!disposed){regions=r;faceState=r?'ready':'fallback';}}).catch(()=>{if(!disposed)faceState='fallback';});
 }
 function draw(now=0){
  if(disposed)return;
  if(start===null)start=now;const t=now-start;
  if(now-last>=40){
   const dt=Number.isFinite(last)?clamp(now-last,16,150):40;last=now;
   const active=!!isSpeaking();let energy=0;
   if(active){try{const e=getSpeechEnergy?.();energy=Number.isFinite(e)?clamp(e,0,1):.28+.17*Math.sin(t*.013)+.13*Math.sin(t*.023);}catch{energy=0;}}
   mouth+=(energy-mouth)*(1-Math.exp(-dt/(energy>mouth?55:95)));
   if(t>blinkAt+180)blinkAt=t+3300+Math.random()*2400;
   const blink=t>=blinkAt&&t<=blinkAt+180?Math.sin(Math.PI*(t-blinkAt)/180):0;
   c.fillStyle='#203b31';c.fillRect(0,0,640,360);
   if(photo){
    const iw=photo.naturalWidth,ih=photo.naturalHeight;
    const base=Math.min(636/iw,296/ih),zoom=1.008+.009*Math.sin(t/2100)+mouth*.007,scale=base*zoom;
    c.save();c.beginPath();c.rect(0,0,640,300);c.clip();c.translate(320+1.6*Math.sin(t/2300),150+1.2*Math.sin(t/1700)+mouth*.7);c.rotate(.004*Math.sin(t/3100)+mouth*.002);c.scale(scale,scale);c.translate(-iw/2,-ih/2);c.drawImage(photo,0,0);
    if(regions){for(const eye of regions.eyes)warpedPatch(photo,eye,1-.80*blink,scratch,c);warpedPatch(photo,regions.mouth,1+.75*mouth,scratch,c);}
    c.restore();
   }else{c.fillStyle='#375b49';c.beginPath();c.arc(320,135,80,0,Math.PI*2);c.fill();c.fillStyle='#ecf2e9';c.font='bold 56px system-ui';c.textAlign='center';c.fillText(name.trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase(),320,154);}
   c.fillStyle='#172d25';c.fillRect(0,300,640,60);c.textAlign='left';c.fillStyle='#fff';c.font='bold 20px system-ui';c.fillText(name,16,324,608);c.fillStyle='#c8dcca';c.font='14px system-ui';c.fillText('AI educational simulation · '+(active?'Speaking':'Ready'),16,347);
   if(active){c.fillStyle='#b8d7a2';for(let i=0;i<5;i++){const h=3+18*mouth*(.5+.5*Math.abs(Math.sin(t/110+i)));c.fillRect(588+i*7,337-h/2,4,h);}}
  }
  frame=requestAnimationFrame(draw);
 }
 function dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(frame);for(const t of stream?.getTracks()||[])t.stop();regions=null;photo=null;}
 try{draw();stream=canvas.captureStream(24);const track=stream.getVideoTracks()[0];if(!track)throw Error('No portrait track');return {track,dispose,animationState:()=>faceState};}catch(e){dispose();throw e;}
}
