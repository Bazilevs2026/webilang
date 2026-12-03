// Webilang Kostya dictation: fixed lesson sentences only; credentials stay server-side.
const sentences=[
  "Self-help books, motivational speakers, and social media influencers routinely tell us that we can and should strive for ultimate happiness—a “10 out of 10” life.",
  "But research suggests we each have a happiness set point, a general baseline that we inevitably return to over time.",
  "Most of us hover around a 5 or 6, no matter what external achievements we rack up.",
  "While we might experience temporary spikes, perhaps after a big promotion or an expensive purchase, those feelings usually fade, and we return to our baseline.",
  "The brain’s tendency to quickly return to that baseline happiness level, no matter how our external circumstances change, is the phenomenon known as hedonic adaptation.",
  "That long-desired purchase becomes just another thing you own, and you go back to feeling like your usual self.",
  "To compensate, many of us seek out a new purchase, thinking this time it will be different.",
  "This achievement treadmill keeps us running toward an ever-moving finish line, preventing us from ever feeling truly satisfied.",
  "But many people who reach this level of financial independence still find themselves asking: Now what?",
  "But beyond a certain level, more money won’t fix deeper issues like loneliness, a lack of purpose, or unresolved emotional wounds."
];
const cache=new Map(), inflight=new Map();
async function synthesize(i){
 const key=process.env.ALIBABA_QWEN_API_KEY||process.env.DASHSCOPE_API_KEY;
 if(!key)throw new Error('Qwen API key not configured');
 const clone=process.env.WEBILANG_KOSTYA_TTS_CLONE_ID;
 const workspace=process.env.ALIBABA_QWEN_WORKSPACE_ID;
 const model=clone?(process.env.WEBILANG_KOSTYA_TTS_MODEL||'qwen-audio-3.1-tts-flash'):'qwen3-tts-flash';
 if(clone&&(!/^ws-[a-zA-Z0-9]+$/.test(workspace||'')||!/^qwen-audio-3\.[01]-tts-(flash|plus)$/.test(model)))throw new Error('Invalid cloned voice configuration');
 const endpoint=clone?'https://'+workspace+'.ap-southeast-1.maas.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer':'https://dashscope-intl.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation';
 const input=clone?{text:sentences[i],voice:clone,format:'mp3',language_hints:['en']}:{text:sentences[i],voice:process.env.WEBILANG_KOSTYA_TTS_VOICE||'Aiden',language_type:'English'};
 const response=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({model,input}),signal:AbortSignal.timeout(25000)});
 const data=await response.json();
 if(!response.ok||data.code)throw new Error('Qwen synthesis failed: '+response.status);
 const audioUrl=data.output?.audio?.url||data.output?.audio_url||data.output?.audio?.audio_url;
 if(!audioUrl)throw new Error('Missing audio URL');
 const url=new URL(audioUrl);
 if(!['http:','https:'].includes(url.protocol)||!/(^|\.)aliyuncs\.com$|(^|\.)alibabacloud\.com$/.test(url.hostname))throw new Error('Unexpected audio host');
 const audio=await fetch(url,{signal:AbortSignal.timeout(10000),redirect:'error'});
 if(!audio.ok)throw new Error('Audio download failed');
 const bytes=Buffer.from(await audio.arrayBuffer());
 if(!bytes.length||bytes.length>4000000)throw new Error('Unexpected audio size');
 const type=audio.headers.get('content-type')||'';
 const mime=bytes.subarray(0,4).toString()==='RIFF'?'audio/wav':type.startsWith('audio/')?type:'audio/mpeg';
 return {bytes,mime,profile:clone?'clone':'preset'};
}
export default async function handler(req,res){
 res.setHeader('Access-Control-Allow-Origin','*');
 res.setHeader('Access-Control-Expose-Headers','X-Webilang-Voice');
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET')return res.status(405).json({error:'GET only'});
 const raw=req.query?.sentence;
 if(typeof raw!=='string'||! /^(?:[1-9]|10)$/.test(raw)||Object.keys(req.query).some(k=>k!=='sentence'))return res.status(400).json({error:'Choose a sentence 1–10'});
 const i=Number(raw)-1;
 try{
  let result=cache.get(i);
  if(!result){
   if(!inflight.has(i))inflight.set(i,synthesize(i).then(x=>{cache.set(i,x);return x}).finally(()=>inflight.delete(i)));
   result=await inflight.get(i);
  }
  res.setHeader('Content-Type',result.mime);
  res.setHeader('X-Webilang-Voice',result.profile);
  res.setHeader('Cache-Control','public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400');
  return res.status(200).end(result.bytes);
 }catch(e){console.error('kostya-dictation',e.message);return res.status(502).json({error:'Qwen dictation audio unavailable'});}
}
