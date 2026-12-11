// Universal media controller. A provider must implement connect({signal}),
// sendAudio(frame), interrupt(info), disconnect(). No external provider is installed.
export class AvatarEngine {
 constructor({view,bridge,onStatus=()=>{}}){this.view=view;this.bridge=bridge;this.onStatus=onStatus;this.mode='photo';this.preferred='photo';this.provider=null;this.abort=null;this.generation=0;this.notify('photo');}
 notify(mode,detail=''){this.mode=mode;try{this.onStatus({mode,detail});}catch(_){}}
 stopProvider(){const p=this.provider;this.provider=null;this.abort?.abort();this.abort=null;this.bridge.setSink(null);if(p)try{Promise.resolve(p.disconnect()).catch(()=>{});}catch(_){}}
 showPhoto(){this.generation++;this.stopProvider();this.preferred='photo';this.view.usePhoto();this.notify('photo');}
 showClassic(){this.generation++;this.stopProvider();this.preferred='classic';this.view.useClassic();this.notify('classic');}
 async connect(provider){
  if(!provider||['connect','sendAudio','interrupt','disconnect'].some(k=>typeof provider[k]!=='function'))throw Error('Invalid avatar provider');
  this.generation++;this.stopProvider();const ticket=this.generation;this.abort=new AbortController();const signal=this.abort.signal;this.provider=provider;this.preferred='photo';this.view.usePhoto();this.notify('connecting');
  try{const stream=await provider.connect({signal});if(ticket!==this.generation)return false;
   const displayed=await this.view.attachStream(stream,()=>{if(ticket===this.generation){this.showPhoto();this.notify('photo','Video ended; using photograph');}});
   if(ticket!==this.generation)return false;if(!displayed)throw Error('Video playback unavailable');
   this.bridge.setSink(provider);this.notify('live');return true;
  }catch(e){if(ticket===this.generation){this.showPhoto();this.notify('photo','Live video unavailable');}return false;}
 }
 endSession(){if(this.provider||this.mode==='live'||this.mode==='connecting')this.showPhoto();}
 interrupt(reason){this.bridge.interrupt(reason);}
 dispose(){this.generation++;this.stopProvider();this.view.dispose();}
}
