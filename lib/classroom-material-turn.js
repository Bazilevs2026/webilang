/* Warm-up controls pacing, never access to shared context. */
(function(root){
 'use strict';
 function materialQuestion(message,hasContext=false){
  const t=String(message||'').replace(/[’‘]/g,"'").toLowerCase();
  if(/\b(?:screen(?:[- ]sharing)?|shared (?:material|screen|lesson|module|page)|slide|highlight(?:ed|ing)?|cursor|what (?:am i (?:sharing|showing)|i(?:'m| am) (?:sharing|showing)|we(?:'re| are) (?:sharing|looking at))|what (?:can|do) you see|(?:can|could|do|are) you (?:see|read|seeing|reading) (?:what|this|that|it|the|my))\b/u.test(t))return true;
  if(/(?:что (?:ты|вы) види(?:шь|те)|(?:видишь|видите|видно).{0,60}(?:экран|материал|слайд|показываю|демонстрирую|выделил|выделяю|это)|(?:экран|слайд|выделенн|курсор|демонстраци))/u.test(t))return true;
  return hasContext&&(/\b(?:explain|read|describe|translate|discuss|look at|tell me about|what (?:does|is)|what's|can you see|do you see|can you read|could you read)\b.{0,65}\b(?:this|that|it|these|word|sentence|passage|paragraph|page|text|picture|image|article|exercise|module|material)\b/u.test(t)||/(?:объясни|прочитай|переведи|опиши|посмотри|что значит).{0,40}(?:это|слово|фраз|текст|абзац|картин|задани)/u.test(t));
 }
 function route(message,context,followup,remaining,skip=false){
  const hasContext=!!(context?.materialConsent===true&&(context.visibleMaterial||context.highlightedMaterial||context.pointedMaterial||context.materialSection)||context?.screenConsent===true);
  const direct=materialQuestion(message,hasContext)||skip===true;
  const warmup=!!followup&&!direct;
  const count=warmup?Math.max(0,Math.min(7,Number.isInteger(remaining)?remaining:0)):0;
  return {direct,hasContext,warmup,remaining:count,socialOnly:warmup&&count>0};
 }
 const api={materialQuestion,route};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.WebilangMaterialTurn=api;
})(typeof window!=='undefined'?window:null);
