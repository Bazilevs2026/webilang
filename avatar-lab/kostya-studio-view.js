// Presentation adapter and local remote-audio diagnostics. No neural provider is installed.
import {AvatarEngine} from './avatar-engine.js?v=1';
import {AvatarAudioBridge} from './avatar-audio-bridge.js?v=3';
import {installBenchmarkSample} from './avatar-benchmark-sample.js?v=1';
export function createStudioView(stage,classic) {
 if(!stage||!classic)throw Error('Studio stage missing');
 const photo=document.createElement('div');photo.className='studio-photo-layer';photo.setAttribute('role','img');photo.setAttribute('aria-label','Photographic reference of Kostya in the Webilang studio');stage.append(photo);
 const video=document.createElement('video');video.playsInline=true;video.autoplay=true;video.muted=true;video.hidden=true;video.className='studio-neural-video';video.setAttribute('aria-label','Realistic tutor video');stage.append(video);
 let generation=0,stream=null,endedHandlers=[];
 function detach(){for(const [track,handler] of endedHandlers)track.removeEventListener('ended',handler);endedHandlers=[];video.pause();video.srcObject=null;stream=null;}
 function useClassic(){++generation;detach();video.hidden=true;classic.style.visibility='';stage.dataset.videoMode='classic';}
 function usePhoto(){useClassic();classic.style.visibility='hidden';stage.dataset.videoMode='photo';}
 async function attachStream(next,onLost=()=>{}){if(!next||typeof next.getVideoTracks!=='function'||!next.getVideoTracks().some(t=>t.readyState==='live'))throw Error('A live video track is required');usePhoto();const ticket=generation;stream=next;video.srcObject=next;const onEnded=()=>{if(ticket===generation&&!next.getVideoTracks().some(t=>t.readyState==='live')){usePhoto();onLost();}};for(const track of next.getVideoTracks()){track.addEventListener('ended',onEnded);endedHandlers.push([track,onEnded]);}
 try{await video.play();if(ticket!==generation)return false;if(!next.getVideoTracks().some(t=>t.readyState==='live')){usePhoto();return false;}video.hidden=false;classic.style.visibility='hidden';stage.dataset.videoMode='video';return true;}catch(error){if(ticket===generation)usePhoto();throw error;}}
 stage.dataset.videoMode='classic';
 return Object.freeze({attachStream,useClassic,usePhoto,dispose(){useClassic();photo.remove();video.remove();}});
}
export function installKostyaStudio({stage,classic,card,start,end,status}) {
 const view=createStudioView(stage,classic),key='webilang.kostya.studio.background.v1';
 const bar=document.createElement('div');bar.className='studio-header';
 bar.innerHTML='<div><small>WEBILANG STUDIO · PILOT</small><strong>Kostya <span>· AI Tutor</span></strong></div><div class="studio-head-actions"><span class="studio-mode">Photo preview · voice only</span><button type="button" class="studio-switch" aria-pressed="false">Classic 3D</button><button type="button" class="studio-expand" aria-label="Toggle fullscreen">⛶</button></div>';
 stage.before(bar);
 const mode=bar.querySelector('.studio-mode'),toggle=bar.querySelector('.studio-switch');
 let benchmarkSample=null;
 const bridge=new AvatarAudioBridge({onStatus:s=>updateDiagnostics(s),onFrame:f=>benchmarkSample?.push(f)});
 const engine=new AvatarEngine({view,bridge,onStatus:({mode:state,detail})=>{mode.textContent=state==='classic'?'Classic 3D':state==='live'?'Live video':state==='connecting'?'Connecting video…':'Photo preview · voice only';mode.title=detail||'';toggle.textContent=state==='classic'?'Photo preview':'Classic 3D';toggle.setAttribute('aria-pressed',String(state==='classic'));}});
 toggle.onclick=()=>{if(engine.mode==='classic')engine.showPhoto();else engine.showClassic();};
 engine.showPhoto();
 const details=document.createElement('details');details.className='studio-settings';details.innerHTML='<summary>Studio settings · Change background</summary><p>The photographic preview already uses the approved Webilang studio. This optional background picker affects Classic 3D only. Selected images stay in this browser.</p><label for="studioBackdrop">Background image</label><input id="studioBackdrop" type="file" accept="image/png,image/jpeg,image/webp"><button type="button" class="secondary" id="studioReset">Restore default</button><p id="studioBackgroundStatus" role="status"></p><p>Photographic preview: still image with the existing voice conversation. Live facial animation is not connected. Classic 3D remains available.</p>';card.append(details);
 const field=details.querySelector('#studioBackdrop'),note=details.querySelector('#studioBackgroundStatus');
 const diagnostic=document.createElement('p');diagnostic.setAttribute('role','status');details.append(diagnostic);
 function updateDiagnostics(s){benchmarkSample?.setActive(s.state==='capturing');diagnostic.textContent='Local Qwen audio bridge: '+s.state+' · '+s.frames+' PCM frames · '+(s.sampleRate?s.sampleRate+' Hz':'waiting for sample rate')+' · '+(s.samples&&s.sampleRate?(s.samples/s.sampleRate).toFixed(1)+' s captured':'no audio yet')+' · '+Math.round(s.peak*100)+'% current peak · '+(s.sessionPeak*100).toFixed(1)+'% session peak · '+s.signalFrames+' non-silent frames ('+s.signalSeconds.toFixed(2)+' s). '+(s.signalFrames>0?'Remote audio signal detected. ':'Waiting for non-silent audio. ')+(s.sinkConnected?'External sink connected.':'No audio transmitted by this bridge.');}
 benchmarkSample=installBenchmarkSample(details);
 updateDiagnostics(bridge.snapshot());
 let hearing=false;
 function observeEvent(event){if(event?.type==='input_audio_buffer.speech_started'&&!hearing){hearing=true;engine.interrupt('learner-speech');}else if(event?.type==='input_audio_buffer.speech_stopped'||event?.type==='response.created')hearing=false;else if(event?.type==='response.cancelled'||event?.type==='response.canceled')engine.interrupt('response-cancelled');}
 function setBackground(data){if(!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(data)||data.length>3000000)throw Error('Invalid background image');stage.style.setProperty('--studio-backdrop','url("'+data+'")');stage.classList.add('studio-custom');}
 try{const saved=localStorage.getItem(key);if(saved)setBackground(saved);}catch(e){note.textContent='Saved background unavailable. Choose it again.';}
 field.onchange=async()=>{const file=field.files?.[0];if(!file)return;if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>15000000){note.textContent='Choose PNG, JPEG or WebP under 15 MB.';return;}const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();const scale=Math.min(1,1672/img.naturalWidth,1200/img.naturalHeight);const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));c.getContext('2d').drawImage(img,0,0,c.width,c.height);const data=c.toDataURL('image/webp',.88);setBackground(data);try{localStorage.setItem(key,data);note.textContent='Studio background saved on this browser.';}catch(e){note.textContent='Background applied for this session; browser storage unavailable.';}}catch(e){note.textContent='Could not open this image. Try JPEG or WebP.';}finally{URL.revokeObjectURL(url);field.value='';}};
 details.querySelector('#studioReset').onclick=()=>{try{localStorage.removeItem(key)}catch(e){}stage.classList.remove('studio-custom');stage.style.removeProperty('--studio-backdrop');note.textContent='Default background restored.';};
 bar.querySelector('.studio-expand').onclick=async()=>{try{if(document.fullscreenElement){await document.exitFullscreen();}else if(document.documentElement.requestFullscreen){await document.documentElement.requestFullscreen();}else{note.textContent='Fullscreen is unavailable in this browser.';details.open=true;}}catch(e){note.textContent='Fullscreen is unavailable here.';details.open=true;}};
 start.textContent='Start conversation';end.textContent='End conversation';
 if(status.textContent.includes('Select Nova or Chaz'))status.textContent='Ready. Start a conversation with Kostya.';
 // The operational status remains available, including errors from the existing voice session.
 status.setAttribute('aria-live','polite');
 return Object.freeze({attachRemote:input=>bridge.attachRemote(input),observeEvent,endSession(){hearing=false;benchmarkSample?.end();engine.endSession();bridge.detach();},connectProvider:provider=>engine.connect(provider),dispose(){benchmarkSample?.clear();engine.dispose();bridge.detach();}});
}
