/* Lukas Direct: bounded silence coaching and safe, text-only feedback highlighting. */
(function(root){
'use strict';
function coach({checkMs=6000,modelMs=8000,extraMs=18000}={}){
 let stage=0,due=null,wait=false,question='';
 function learner(text=''){stage=0;due=null;question='';wait=/\b(?:more time|give me (?:a|some|another) (?:minute|moment|time)|let me think|one moment|just a (?:second|moment)|wait (?:a|one) (?:second|moment|minute))\b|(?:ещ[её] немного времени|дайте? (?:мне )?(?:время|минуту)|секунду|подождите?|дай подумать|мне нужно подумать)/i.test(String(text));}
 function tutorFinished(now){if(stage<2){due=now+(wait?extraMs:stage===0?checkMs:modelMs);wait=false;}else due=null;}
 function pause(now){if(due!==null)due=Math.max(due,now+(stage===0?checkMs:modelMs));}
 function take(now,lastTutor=''){if(due===null||now<due||stage>=2)return null;due=null;if(stage===0)question=String(lastTutor||'').slice(-650);stage++;return {kind:stage===1?'check':'model',question};}
 return {learner,tutorFinished,pause,take};
}
function cue(action,name,level,lang){
 const who=JSON.stringify(String(name||'').slice(0,42)),original=JSON.stringify(action.question||'');
 return '[PRIVATE CLASSROOM TIMING CUE (not a student utterance). The learner has not answered your last invitation. Speak in '+(lang==='ru'?'Russian':'English')+' at '+level+'. '+(action.kind==='check'?'Gently check in using their preferred name '+who+' if known: ask whether they need a little more time. One short question only. Do not lecture or accuse them of being absent.':'Give one very short possible model answer (or two brief alternatives for upper levels) to your original question '+original+'. Clearly frame it as an example, not the student’s opinion. Then invite the learner to try; if there was no clear question, ask one simple relevant question instead.')+' Stop and listen; be ready for interruption. Do not repeat this cue or mention the timer.]';
}
function tokens(s){return String(s||'').match(/[\p{L}\p{M}\p{N}]+(?:['’\-][\p{L}\p{M}\p{N}]+)*|\s+|[^\s]/gu)||[];}
function words(t){return t.map((x,i)=>({x,i})).filter(o=>/[\p{L}\p{N}]/u.test(o.x));}
function focusIndices(t,focus){const f=words(tokens(focus)).map(o=>o.x.toLocaleLowerCase()),w=words(t),out=new Set();if(!f.length)return out;for(let i=0;i+f.length<=w.length;i++)if(f.every((v,j)=>v===w[i+j].x.toLocaleLowerCase()))for(let j=0;j<f.length;j++)out.add(w[i+j].i);return out;}
function changes(original,correction,focus=''){
 const a=tokens(original),b=tokens(correction),x=words(a),y=words(b),m=x.length,n=y.length,dp=Array.from({length:m+1},()=>new Uint16Array(n+1));
 for(let i=m-1;i>=0;i--)for(let j=n-1;j>=0;j--)dp[i][j]=x[i].x.toLocaleLowerCase()===y[j].x.toLocaleLowerCase()?1+dp[i+1][j+1]:Math.max(dp[i+1][j],dp[i][j+1]);
 let i=0,j=0,old=new Set(x.map(v=>v.i)),fresh=new Set(y.map(v=>v.i));
 while(i<m&&j<n){if(x[i].x.toLocaleLowerCase()===y[j].x.toLocaleLowerCase()){old.delete(x[i++].i);fresh.delete(y[j++].i);}else if(dp[i+1][j]>=dp[i][j+1])i++;else j++;}
 const selected=focusIndices(b,focus);for(const index of selected)fresh.add(index);
 const segments=(t,set)=>t.map((text,index)=>({text,highlight:set.has(index)}));
 return {original:segments(a,old),correction:segments(b,fresh)};
}
const api={coach,cue,changes};if(typeof module!=='undefined')module.exports=api;else root.WebilangLukasInteraction=api;
})(typeof window!=='undefined'?window:null);
