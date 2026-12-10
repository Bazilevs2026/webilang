// A disclosed portrait simulation; not a face reenactment or a cloned voice.
export async function createArtistVideo(isSpeaking,role){
 const canvas=document.createElement('canvas');canvas.width=640;canvas.height=360;
 const c=canvas.getContext('2d',{alpha:false});if(!c||!canvas.captureStream)throw Error('Portrait video unsupported');
 let photo=null,stream=null,frame=0,disposed=false,last=0;
 const name=String(role.name||'Artist').slice(0,90);
 if(typeof role.portrait==='string'&&role.portrait.length<=350000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(role.portrait)){
  try{const img=new Image();img.src=role.portrait;await img.decode();if(img.naturalWidth&&img.naturalHeight)photo=img;}catch{}
 }
 function draw(now=0){
  if(disposed)return;
  if(now-last>=40||!last){
   last=now;const active=!!isSpeaking();c.fillStyle='#203b31';c.fillRect(0,0,640,360);
   if(photo){const scale=Math.min(640/photo.naturalWidth,300/photo.naturalHeight);const w=photo.naturalWidth*scale,h=photo.naturalHeight*scale;c.drawImage(photo,(640-w)/2,(300-h)/2,w,h);}
   else{c.fillStyle='#375b49';c.beginPath();c.arc(320,135,80,0,Math.PI*2);c.fill();c.fillStyle='#ecf2e9';c.font='bold 56px system-ui';c.textAlign='center';c.fillText(name.trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase(),320,154);}
   c.fillStyle='#172d25';c.fillRect(0,300,640,60);c.textAlign='left';c.fillStyle='#fff';c.font='bold 20px system-ui';c.fillText(name,16,324,608);c.fillStyle='#c8dcca';c.font='14px system-ui';c.fillText('AI educational simulation · '+(active?'Speaking':'Ready'),16,347);
   if(active){c.fillStyle='#b8d7a2';for(let i=0;i<5;i++){const h=4+12*Math.abs(Math.sin(now/110+i));c.fillRect(588+i*7,337-h/2,4,h);}}
  }
  frame=requestAnimationFrame(draw);
 }
 function dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(frame);for(const t of stream?.getTracks()||[])t.stop();}
 try{draw();stream=canvas.captureStream(24);const track=stream.getVideoTracks()[0];if(!track)throw Error('No portrait track');return {track,dispose};}catch(e){dispose();throw e;}
}
