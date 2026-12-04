const grammarTopics=['present perfect continuous','past perfect continuous','future perfect continuous','present continuous','past continuous','future continuous','present perfect','past perfect','future perfect','present simple','past simple','future simple'];
function visionTopicFrom(text){const t=String(text||'').toLowerCase();return grammarTopics.find(x=>t.includes(x)||t.includes(x.replace('continuous','progressive')))||'';}
function visionBuildPlan(topic,level,minutes){
 const grammar=visionTopicFrom(topic),goal=grammar?'Use '+grammar+' accurately in a meaningful sentence.':'Explain a key idea about '+topic+' and use relevant language in an original response.';
 const grammarGuide=grammar==='present continuous'?'Use am/is/are + verb-ing for actions in progress; avoid past simple examples.':grammar?'Model only the requested target structure and check its form and meaning.':'Use level-appropriate vocabulary; do not invent facts or source material.';
 const weights=[.1,.2,.2,.25,.15,.1];let used=0;
 const stages=[
 ['Readiness','Introduce '+topic+' and ask Are you ready? Wait for a spoken or deliberate gesture response.'],
 ['Model','Explain one key idea in simple language. '+grammarGuide+' End with a yes/no check.'],
 ['Guided practice','Provide a relevant worked example and elicit a short answer. Clarify and check again when requested.'],
 ['Independent production',grammar?'Ask the learner to produce an original '+grammar+' sentence. Give specific, supportive feedback.':'Invite an original spoken opinion or explanation about '+topic+'. Ask a relevant follow-up.'],
 ['Feedback','Respond only to observed spoken language or explicit answers; distinguish form, meaning and communication. Offer one actionable improvement.'],
 ['Reflection','Summarize what was practised. Ask what the learner wants to revisit; conclude only when they are ready.']
 ].map(([name,instruction],i)=>{const end=i===5?minutes:Math.round(minutes*weights.slice(0,i+1).reduce((a,b)=>a+b,0)*10)/10;const duration=Math.round((end-used)*10)/10;used=end;return {name,minutes:duration,instruction};});
 return {topic,level,minutes,goal,stages};
}
function visionIsYesNo(text){
 const raw=String(text||'').trim();
 const q=raw.split(/(?<=[.!?])\s+/).pop()?.trim().replace(/^(?:okay|right|so|now|well|great|alright)[, ]+\s*/i,'')||'';
 if(/^(?:ready|all clear|any questions|another example|make sense|understood)[?.!]?$/i.test(q))return q;
 if(!q||! /^(?:am|is|are|was|were|do|does|did|have|has|had|can|could|will|would|shall|should|may|might|must)\b/i.test(q)||/\bor\b/i.test(q))return '';
 if(!q.endsWith('?')&&!/^(?:are you|do you|did you|have you|would you|could you|can you|will you|shall we|should we|is (?:that|this|it)|does (?:that|this|it)|has (?:that|this|it))\b/i.test(q))return '';
 return q.slice(0,300);
}
function visionHeadMotion(samples,sensitivity='high'){
 if(samples.length<5)return '';
 const threshold=sensitivity==='high'?5.5:sensitivity==='low'?13:8;
 function axis(key){
  const v=samples.map(p=>p[key]);const range=Math.max(...v)-Math.min(...v);
  let up=0,down=0;for(let i=1;i<v.length;i++){const d=v[i]-v[i-1];if(d>.18)up+=d;else if(d<-.18)down-=d;}
  return {range,up,down};
 }
 const p=axis('pitch'),y=axis('yaw');
 const cycle=a=>a.range>=threshold&&Math.min(a.up,a.down)>=threshold*.3;
 if(cycle(p)&&p.range>y.range*1.12)return 'Nod — possible yes';
 if(cycle(y)&&y.range>p.range*1.12)return 'Head shake — possible no';
 return '';
}
function visionPose(result){
 // Use the canonical transformation matrix when present. Landmark geometry is
 // independently available and remains usable if the matrix is missing.
 const l=result.faceLandmarks?.[0],m=result.facialTransformationMatrixes?.[0]?.data;
 if(!l||l.length<455)return null;
 const n=l[1],left=l[234],right=l[454],top=l[10],bottom=l[152],e1=l[33],e2=l[263];
 const width=Math.hypot(right.x-left.x,right.y-left.y),height=Math.hypot(bottom.x-top.x,bottom.y-top.y);
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<.005||height<.005)return null;
 const eyeMid={x:(e1.x+e2.x)/2,y:(e1.y+e2.y)/2};
 // Nose displacement relative to face and eye centres is invariant to translation.
 const horizontal=(n.x-(left.x+right.x)/2)/width;
 const vertical=(n.y-eyeMid.y)/height;
 const geom={yaw:horizontal*180,pitch:vertical*240};
 let matrix=null;
 if(m?.length===16){
   const pitch=Math.atan2(-m[9],Math.hypot(m[8],m[10]))*180/Math.PI,yaw=Math.atan2(m[8],m[10])*180/Math.PI;
   if(Number.isFinite(pitch)&&Number.isFinite(yaw))matrix={pitch,yaw};
 }
 return {geom,matrix};
}

function visionHasQuestion(text){
 const t=String(text||'').trim();if(visionIsYesNo(t))return true;
 const last=t.split(/(?<=[.!?])\s+/).pop()?.trim()||'';
 return /\?\s*$/.test(last)||/^(?:what|why|how|when|where|which|who|whose|whom|tell me|give me|try|complete|make|say|describe|explain|your turn|расскажите|назовите|объясните|попробуйте|скажите)\b/i.test(last);
}
function yesNoQuestion(text){
 const en=visionIsYesNo(text);if(en)return en;
 const q=String(text||'').trim().split(/(?<=[.!?])\s+/).pop()||'';
 return /^(?:всё понятно|все понятно|понятно ли|вы готовы|готовы ли|ты готов|нужен ли|хотите ли|хотите |нужно ли|согласны ли|вы согласны|можете ли|понятен ли|есть ли|это понятно)/iu.test(q)&&q.endsWith('?')&&!/\sили\s/iu.test(q)?q.slice(0,300):'';
}
function approvedRules(records,max=20){return (Array.isArray(records)?records:[]).filter(r=>r?.status==='approved'&&typeof r.context==='string'&&typeof r.signal==='string'&&typeof r.response==='string').slice(0,max).map(r=>({status:'approved',id:String(r.id||'').slice(0,80),context:r.context.slice(0,400),signal:r.signal.slice(0,300),response:r.response.slice(0,700)}));}
function ruleText(records){return approvedRules(records,30).map(r=>r.id+' | Context: '+r.context+' | Signal: '+r.signal+' | Response: '+r.response).join('\n').slice(0,16000);}
if(typeof module!=='undefined')module.exports={visionTopicFrom,visionBuildPlan,visionIsYesNo,visionHasQuestion,yesNoQuestion,visionHeadMotion,visionPose,approvedRules,ruleText};
if(typeof window!=='undefined')window.WebilangClassroomPedagogy={visionTopicFrom,visionBuildPlan,visionIsYesNo,visionHasQuestion,yesNoQuestion,visionHeadMotion,visionPose,approvedRules,ruleText};
