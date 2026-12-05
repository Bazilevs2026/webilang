import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
// A real canvas video track published by the AI participant, not a local-only picture.
export async function createChazVideo(isSpeaking,teacher='chaz'){
 const model=['chaz','kostya','nova'].includes(teacher)?teacher:'chaz';
 const scene=new THREE.Scene();scene.background=new THREE.Color(0xdce7df);
 const WIDTH=640,HEIGHT=360;
 const camera=new THREE.PerspectiveCamera(34,WIDTH/HEIGHT,.05,100);
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true});
 renderer.setPixelRatio(1);renderer.setSize(WIDTH,HEIGHT,false);
 renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.03;
 const canvas=renderer.domElement;
 scene.add(new THREE.HemisphereLight(0xffffff,0xc6cfb6,2.5));
 const sun=new THREE.DirectionalLight(0xffffff,2.4);sun.position.set(-3,5,5);scene.add(sun);
 let vrm=null,stream=null,frameId=0,disposed=false,background=null;
 function dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(frameId);for(const t of stream?.getTracks()||[])t.stop();if(vrm){scene.remove(vrm.scene);VRMUtils.deepDispose(vrm.scene);}background?.dispose();renderer.dispose();renderer.forceContextLoss();}
 try{
  if(typeof canvas.captureStream!=='function')throw Error('Canvas video capture is unsupported.');
  // Reuse a bundled Webilang interior, cropped proportionally to the 16:9 camera.
  try{
   background=await new THREE.TextureLoader().loadAsync('/avatar-lab/backgrounds/family-home.jpg');
   background.colorSpace=THREE.SRGBColorSpace;
   const a=background.image.width/background.image.height,b=WIDTH/HEIGHT;
   const x=a>b?b/a:1,y=a<b?a/b:1;
   background.repeat.set(x,y);background.offset.set((1-x)/2,(1-y)/2);
   scene.background=background;
  }catch(e){console.warn('Chaz interior unavailable; using neutral background.',e);}
  const loader=new GLTFLoader();loader.register(parser=>new VRMLoaderPlugin(parser));
  const gltf=await loader.loadAsync('/avatar-lab/models/'+model+'.vrm');
  vrm=gltf.userData.vrm;if(!vrm)throw Error('Chaz model unavailable.');
  VRMUtils.rotateVRM0(vrm);scene.add(vrm.scene);
  const hum=vrm.humanoid;
  for(const [bone,angle] of Object.entries({leftUpperArm:1.19,rightUpperArm:-1.19,leftLowerArm:.12,rightLowerArm:-.12,leftHand:-.04,rightHand:.04})){
   const n=hum?.getNormalizedBoneNode(bone);if(n)n.rotation.z=angle;
  }
  vrm.update(0);vrm.scene.updateWorldMatrix(true,true);
  const bounds=new THREE.Box3().setFromObject(vrm.scene),h=Math.max(.8,bounds.max.y-bounds.min.y);
  const target=new THREE.Vector3((bounds.min.x+bounds.max.x)/2,bounds.min.y+h*.89,(bounds.min.z+bounds.max.z)/2);
  hum?.getNormalizedBoneNode('head')?.getWorldPosition(target);target.y-=h*.035;
  const distance=Math.max(.35,(h*.37/2)/Math.tan(THREE.MathUtils.degToRad(camera.fov)/2));
  camera.position.set(target.x,target.y,target.z+distance);camera.lookAt(target);camera.updateProjectionMatrix();
  const clock=new THREE.Clock();let blinkAt=2.5,blinkStart=-1,lastFrame=-1;
  function draw(){
   if(disposed)return;
   const dt=Math.min(clock.getDelta(),.05),t=clock.elapsedTime,active=!!isSpeaking();
   if(t>=blinkAt){blinkStart=t;blinkAt=t+2.5+Math.random()*3.6;}
   const b=(t-blinkStart)/.19,blink=b>=0&&b<=1?Math.sin(Math.PI*b):0;
   const head=hum?.getNormalizedBoneNode('head');if(head){head.rotation.y=.028*Math.sin(t*.48)+(active?.017*Math.sin(t*1.55):0);head.rotation.x=.009*Math.sin(t*.82)+(active?.016*Math.sin(t*2.05):0);head.rotation.z=.011*Math.sin(t*.39);}
   const em=vrm.expressionManager;if(em){em.setValue('aa',active?.14+.57*Math.abs(Math.sin(t*10.5)*Math.cos(t*3.7)):0);em.setValue('blink',blink);if(em.getExpression?.('happy'))em.setValue('happy',active?.055:.025);}
   vrm.update(dt);if(t-lastFrame>=1/24){renderer.render(scene,camera);lastFrame=t;}
   frameId=requestAnimationFrame(draw);
  }
  renderer.render(scene,camera);stream=canvas.captureStream(24);
  const track=stream.getVideoTracks()[0];if(!track)throw Error('Canvas returned no video track.');track.contentHint='motion';draw();
  return {track,dispose};
 }catch(e){dispose();throw e;}
}