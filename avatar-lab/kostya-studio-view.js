// Presentation adapter: opt-in, administrator-only Anam pilot plus classic and photo fallbacks.
import {AvatarEngine} from './avatar-engine.js?v=1';
import {AvatarAudioBridge} from './avatar-audio-bridge.js?v=3';
import {installBenchmarkSample} from './avatar-benchmark-sample.js?v=1';
export function createStudioView(stage,classic) {
 if(!stage||!classic)throw Error('Studio stage missing');
 const photo=document.createElement('div');photo.className='studio-photo-layer';photo.setAttribute('role','img');photo.setAttribute('aria-label','Photographic reference of Kostya in the Webilang studio');stage.append(photo);
 const video=document.createElement('video');video.playsInline=true;video.autoplay=true;video.muted=true;video.hidden=true;video.className='studio-neural-video';video.setAttribute('aria-label','Realistic tutor video');stage.append(video);
 let generation=0,stream=null,endedHandlers=[];
 function detach(){video.muted=true;for(const [track,handler] of endedHandlers)track.removeEventListener('ended',handler);endedHandlers=[];video.pause();video.srcObject=null;stream=null;}
 function useClassic(){++generation;detach();video.hidden=true;classic.style.visibility='';stage.dataset.videoMode='classic';}
 function usePhoto(){useClassic();classic.style.visibility='hidden';stage.dataset.videoMode='photo';}
 async function attachStream(next,onLost=()=>{}){if(!next||typeof next.getVideoTracks!=='function'||!next.getVideoTracks().some(t=>t.readyState==='live'))throw Error('A live video track is required');usePhoto();const ticket=generation;stream=next;video.srcObject=next;const onEnded=()=>{if(ticket===generation&&!next.getVideoTracks().some(t=>t.readyState==='live')){usePhoto();onLost();}};for(const track of next.getVideoTracks()){track.addEventListener('ended',onEnded);endedHandlers.push([track,onEnded]);}
 try{await video.play();if(ticket!==generation)return false;if(!next.getVideoTracks().some(t=>t.readyState==='live')){usePhoto();return false;}video.hidden=false;classic.style.visibility='hidden';stage.dataset.videoMode='video';return true;}catch(error){if(ticket===generation)usePhoto();throw error;}}
 stage.dataset.videoMode='classic';
 return Object.freeze({attachStream,useClassic,usePhoto,async enableLiveAudio(){if(!stream?.getAudioTracks().some(t=>t.readyState==='live'))throw Error('Anam audio track missing');video.muted=false;try{await video.play();}catch(e){video.muted=true;throw e;}},disableLiveAudio(){video.muted=true;},getStream:()=>stream,dispose(){useClassic();photo.remove();video.remove();}});
}
export function installKostyaStudio({stage,classic,card,start,end,status,onAudioRoute=()=>{}}) {
 const view=createStudioView(stage,classic),key='webilang.kostya.studio.background.v1';
 const bar=document.createElement('div');bar.className='studio-header';
 bar.innerHTML='<div><small>WEBILANG STUDIO · PILOT</small><strong>Kostya <span>· AI Tutor</span></strong></div><div class="studio-head-actions"><span class="studio-mode">Photo preview · voice only</span><button type="button" class="studio-switch" aria-pressed="false">Classic 3D</button><button type="button" class="studio-switch studio-realistic" hidden aria-pressed="false">Realistic Kostya</button><button type="button" class="studio-expand" aria-label="Toggle fullscreen">⛶</button></div>';
 stage.before(bar);
 const mode=bar.querySelector('.studio-mode'),toggle=bar.querySelector('.studio-switch'),realistic=bar.querySelector('.studio-realistic');
 bar.querySelector('.studio-head-actions').style.flexWrap='wrap';
 const liveNote=document.createElement('p');liveNote.className='studio-live-note';liveNote.hidden=true;liveNote.setAttribute('role','status');liveNote.style.cssText='font-size:12px;color:#526750;margin:8px 0;overflow-wrap:anywhere';stage.after(liveNote);
 const timing=document.createElement('p');timing.hidden=true;timing.style.cssText='font-size:12px;color:#526750;margin:4px 0;font-variant-numeric:tabular-nums';liveNote.after(timing);
 let benchmarkSample=null,selected=false,sessionActive=false,provider=null,transport=null,timer=0,run=0,providerAudio=false,liveModule=null,speechCheck=0,submitted=0,responding=false,turnAt=0,firstSent=0,monitor=null,monitorGain=null,monitorSource=null,monitorRAF=0,monitorData=null;
 function stopMonitor(){cancelAnimationFrame(monitorRAF);monitorRAF=0;try{monitorSource?.disconnect();monitor?.disconnect();monitorGain?.disconnect();}catch{}monitor=null;monitorGain=null;monitorSource=null;monitorData=null;}
 function watchOutput(context){stopMonitor();try{monitorSource=context.createMediaStreamSource(view.getStream());monitor=context.createAnalyser();monitor.fftSize=512;monitorData=new Float32Array(monitor.fftSize);monitorGain=context.createGain();monitorGain.gain.value=0;monitorSource.connect(monitor);monitor.connect(monitorGain);monitorGain.connect(context.destination);const tick=()=>{if(!monitor)return;monitor.getFloatTimeDomainData(monitorData);let energy=0;for(const x of monitorData)energy+=x*x;if(firstSent&&Math.sqrt(energy/monitorData.length)>.004){const now=performance.now();timing.hidden=false;timing.textContent='Last turn: Qwen → Anam input '+((firstSent-turnAt)/1000).toFixed(2)+' s · Anam input → output '+((now-firstSent)/1000).toFixed(2)+' s · total '+((now-turnAt)/1000).toFixed(2)+' s';firstSent=0;turnAt=0;}monitorRAF=requestAnimationFrame(tick);};monitorRAF=requestAnimationFrame(tick);}catch{stopMonitor();}}
 function route(enabled){if(providerAudio===enabled)return;providerAudio=enabled;try{onAudioRoute(enabled);}catch(e){console.warn('Avatar audio route',e);}}
 function syncButtons(){realistic.setAttribute('aria-pressed',String(selected));realistic.textContent=provider?'Stop realistic mode':selected?'Realistic Kostya ✓':'Realistic Kostya';realistic.disabled=sessionActive&&!selected&&!provider;toggle.textContent=selected||provider?'Classic 3D':engine.mode==='classic'?'Photo preview':'Classic 3D';}
 function stopRealistic(message='',keepSelection=false){++run;stopMonitor();firstSent=0;turnAt=0;clearTimeout(timer);clearTimeout(speechCheck);speechCheck=0;submitted=0;responding=false;timer=0;const had=!!provider||selected;provider=null;const old=transport;transport=null;selected=keepSelection&&selected;view.disableLiveAudio();if(had){if(selected)engine.showPhoto();else engine.showClassic();}route(false);old?.remove();if(message)liveNote.textContent=message;syncButtons();}
 async function beginSession(context){
  sessionActive=true;syncButtons();if(!selected||!liveModule)return false;
  const ticket=++run;submitted=0;let failure='';liveNote.textContent='Connecting realistic Kostya…';timer=setTimeout(()=>{if(ticket===run)stopRealistic('75-second pilot finished. Continuing with Classic 3D.');},75000);
  transport=document.createElement('video');transport.id='wl-anam-live-'+ticket;transport.hidden=true;transport.muted=true;transport.playsInline=true;transport.autoplay=true;stage.append(transport);
  const fail=reason=>{if(ticket===run)stopRealistic(reason+' Continuing with Classic 3D.');};
  try{
   provider=new liveModule.LiveAnamProvider({video:transport,getToken:async signal=>{try{return await liveModule.getAnamPilotToken(signal);}catch(e){failure=e.message;throw e;}},onClosed:()=>fail('Anam session ended.'),onFault:reason=>queueMicrotask(()=>fail(reason)),onProgress:seconds=>{if(ticket!==run)return;if(turnAt&&!firstSent)firstSent=performance.now();submitted=seconds;liveNote.textContent='Anam connected · '+seconds.toFixed(1)+' s of live Qwen speech submitted.';}});
   syncButtons();
   const ok=await engine.connect(provider);if(ticket!==run)return false;
   if(!ok)throw Error(failure||'Could not connect Anam.');
   await view.enableLiveAudio();if(ticket!==run){view.disableLiveAudio();return false;}
   route(true);if(context)watchOutput(context);liveNote.textContent='Realistic Kostya connected · live Qwen voice · private 75-second pilot.';syncButtons();return true;
  }catch(e){fail(e.message||'Realistic mode unavailable.');return false;}
 }
 const bridge=new AvatarAudioBridge({onStatus:s=>updateDiagnostics(s),onFrame:f=>benchmarkSample?.push(f)});
 const engine=new AvatarEngine({view,bridge,onStatus:({mode:state,detail})=>{mode.textContent=state==='classic'?'Classic 3D':state==='live'?'Live realistic AI avatar':state==='connecting'?'Connecting video…':'Photo preview · voice only';mode.title=detail||'';toggle.textContent=state==='classic'?'Photo preview':'Classic 3D';toggle.setAttribute('aria-pressed',String(state==='classic'));if(state!=='live'&&providerAudio){view.disableLiveAudio();route(false);const current=run;queueMicrotask(()=>{if(current===run&&provider)stopRealistic('Live video ended. Continuing with Classic 3D.');});}}});
 toggle.onclick=()=>{if(selected||provider){stopRealistic('Classic 3D selected.');return;}if(engine.mode==='classic')engine.showPhoto();else engine.showClassic();syncButtons();};
 realistic.onclick=()=>{if(selected||provider){stopRealistic('Classic 3D selected.');return;}if(sessionActive||!liveModule)return;selected=true;engine.showPhoto();liveNote.textContent='Realistic mode selected. Start conversation to send only Kostya’s Qwen speech to Anam. Uses Anam minutes; stops after 75 seconds.';syncButtons();};
 engine.showPhoto();syncButtons();
 void import('./live-anam-session.js?v=3').then(async m=>{if(await m.isAnamAdmin()){liveModule=m;realistic.hidden=false;liveNote.hidden=false;liveNote.textContent='Private pilot: select Realistic Kostya before starting a conversation. Tutor speech only; 75-second limit.';syncButtons();}}).catch(()=>{});
 const onHidden=()=>{if(document.hidden&&provider)stopRealistic('Realistic pilot stopped when the page was hidden. Classic 3D remains available.');};
 document.addEventListener('visibilitychange',onHidden);
 window.addEventListener('pagehide',onHidden);
 const details=document.createElement('details');details.className='studio-settings';details.innerHTML='<summary>Studio settings · Change background</summary><p>The photographic preview already uses the approved Webilang studio. This optional background picker affects Classic 3D only. Selected images stay in this browser.</p><label for="studioBackdrop">Background image</label><input id="studioBackdrop" type="file" accept="image/png,image/jpeg,image/webp"><button type="button" class="secondary" id="studioReset">Restore default</button><p id="studioBackgroundStatus" role="status"></p><p>Photo preview: still image with the existing voice conversation. Realistic mode is an optional administrator-only Anam pilot. Classic 3D remains available.</p>';card.append(details);
 const field=details.querySelector('#studioBackdrop'),note=details.querySelector('#studioBackgroundStatus');
 const diagnostic=document.createElement('p');diagnostic.setAttribute('role','status');details.append(diagnostic);
 function updateDiagnostics(s){benchmarkSample?.setActive(s.state==='capturing');diagnostic.textContent='Local Qwen audio bridge: '+s.state+' · '+s.frames+' PCM frames · '+(s.sampleRate?s.sampleRate+' Hz':'waiting for sample rate')+' · '+(s.samples&&s.sampleRate?(s.samples/s.sampleRate).toFixed(1)+' s captured':'no audio yet')+' · '+Math.round(s.peak*100)+'% current peak · '+(s.sessionPeak*100).toFixed(1)+'% session peak · '+s.signalFrames+' non-silent frames ('+s.signalSeconds.toFixed(2)+' s). '+(s.signalFrames>0?'Remote audio signal detected. ':'Waiting for non-silent audio. ')+(s.sinkConnected?'External sink connected.':'No audio transmitted by this bridge.');}
 benchmarkSample=installBenchmarkSample(details);
 updateDiagnostics(bridge.snapshot());
 let hearing=false;
 function observeEvent(event){
 const type=event?.type;
 if(type==='input_audio_buffer.speech_started'&&!hearing){hearing=true;responding=false;turnAt=0;firstSent=0;clearTimeout(speechCheck);provider?.setListening(true);engine.interrupt('learner-speech');}
 else if(type==='input_audio_buffer.speech_stopped'||type==='response.created'){hearing=false;provider?.setListening(false);if(type==='input_audio_buffer.speech_stopped'){turnAt=performance.now();firstSent=0;}}
 else if(type==='response.cancelled'||type==='response.canceled'){responding=false;clearTimeout(speechCheck);engine.interrupt('response-cancelled');}
 if(provider&&type==='response.created'){if(!turnAt){turnAt=performance.now();firstSent=0;}responding=true;clearTimeout(speechCheck);const ticket=run,baseline=submitted;liveNote.textContent='Qwen is answering · waiting for live audio…';speechCheck=setTimeout(()=>{if(ticket===run&&provider&&submitted<=baseline+.02)stopRealistic('No Qwen speech reached Anam. Returning to direct Qwen sound and Classic 3D.');},12000);}
 if(provider&&type==='error')liveNote.textContent='Qwen error: '+String(event.error?.message||'unknown').slice(0,180);
}
 function setBackground(data){if(!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(data)||data.length>3000000)throw Error('Invalid background image');stage.style.setProperty('--studio-backdrop','url("'+data+'")');stage.classList.add('studio-custom');}
 try{const saved=localStorage.getItem(key);if(saved)setBackground(saved);}catch(e){note.textContent='Saved background unavailable. Choose it again.';}
 field.onchange=async()=>{const file=field.files?.[0];if(!file)return;if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>15000000){note.textContent='Choose PNG, JPEG or WebP under 15 MB.';return;}const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();const scale=Math.min(1,1672/img.naturalWidth,1200/img.naturalHeight);const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));c.getContext('2d').drawImage(img,0,0,c.width,c.height);const data=c.toDataURL('image/webp',.88);setBackground(data);try{localStorage.setItem(key,data);note.textContent='Studio background saved on this browser.';}catch(e){note.textContent='Background applied for this session; browser storage unavailable.';}}catch(e){note.textContent='Could not open this image. Try JPEG or WebP.';}finally{URL.revokeObjectURL(url);field.value='';}};
 details.querySelector('#studioReset').onclick=()=>{try{localStorage.removeItem(key)}catch(e){}stage.classList.remove('studio-custom');stage.style.removeProperty('--studio-backdrop');note.textContent='Default background restored.';};
 bar.querySelector('.studio-expand').onclick=async()=>{try{if(document.fullscreenElement){await document.exitFullscreen();}else if(document.documentElement.requestFullscreen){await document.documentElement.requestFullscreen();}else{note.textContent='Fullscreen is unavailable in this browser.';details.open=true;}}catch(e){note.textContent='Fullscreen is unavailable here.';details.open=true;}};
 start.textContent='Start conversation';end.textContent='End conversation';
 if(status.textContent.includes('Select Nova or Chaz'))status.textContent='Ready. Start a conversation with Kostya.';
 // The operational status remains available, including errors from the existing voice session.
 status.setAttribute('aria-live','polite');
 return Object.freeze({beginSession,usesProviderAudio:()=>providerAudio,async enableSound(){if(!providerAudio)return false;try{await view.enableLiveAudio();return true;}catch{stopRealistic('Browser blocked avatar sound. Continuing with Classic 3D.');return false;}},stopRealistic:()=>{if(provider||selected)stopRealistic('Realistic session stopped.');},async attachRemote(input){const ok=await bridge.attachRemote(input);if((!ok||input.context.state!=='running')&&provider)stopRealistic('Live audio capture unavailable. Continuing with Classic 3D.');return ok;},observeEvent,endSession(){hearing=false;sessionActive=false;benchmarkSample?.end();if(provider||selected)stopRealistic('Session ended. Select Realistic Kostya to test again.');else engine.endSession();bridge.detach();syncButtons();},connectProvider:p=>engine.connect(p),dispose(){sessionActive=false;stopRealistic();document.removeEventListener('visibilitychange',onHidden);window.removeEventListener('pagehide',onHidden);benchmarkSample?.clear();engine.dispose();bridge.detach();}});
}
