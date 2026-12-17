const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const P=require('../lib/lukas-universal-plans');
test('all modules, levels, durations and delivery materials have contiguous timed tasks within invitation limit',()=>{
 for(const m of P.modules)for(const l of P.levels)for(const d of [10,20,21,30,40,50,60])for(const mode of ['module','guide','conversation']){
  const p=P.teacherPlan(m.id,l,'',d,mode);
  const ranges=[...p.brief.matchAll(/^(\d+)–(\d+) min ·/gm)].map(x=>[Number(x[1]),Number(x[2])]);
  assert.equal(ranges[0][0],0);assert.equal(ranges.at(-1)[1],d);
  ranges.forEach((r,i)=>{assert.ok(r[0]<r[1]);if(i)assert.equal(r[0],ranges[i-1][1]);});
  assert.equal(p.stageCount,ranges.length);
  assert.ok(p.brief.length+p.objective.length+m.title.length+40<=2500);
 }
});
test('60-minute Jobs & Money is substantially more detailed than 10 minutes',()=>{
 const long=P.teacherPlan('jobs','B1','',60,'module'),short=P.teacherPlan('jobs','B1','',10,'module');
 assert.equal(long.stageCount,8);assert.ok(long.brief.includes('31–41 min · Roleplay round 1'));
 assert.ok(long.brief.includes('41–52 min · Roleplay round 2'));
 assert.ok(long.brief.includes('52–60 min · Feedback'));
 assert.match(long.brief,/Baz’s first business/);
 assert.match(long.brief,/salary or flexible working hours/);
 assert.ok(long.brief.length>short.brief.length);
});
test('scheduler with missing supervised CEFR uses curriculum level and never falls back to 30 minutes',()=>{
 const html=fs.readFileSync(require('node:path').join(__dirname,'../webilang-global/webilang-classroom.html'),'utf8');
 const start=html.indexOf('function template(){\n  if(mode.value'),end=html.indexOf('\n function update(){',start);
 assert.ok(start>=0&&end>start);
 const mod={value:'jobs'},elements={wlLukasDelivery:{value:'supervised'},wlAdminLevel:{value:''},wlAdminMinutes:{value:'60'},wlAdminObjective:{value:''},wlAdminBrief:{value:''},wlAdminPlanStatus:{},topic:{value:''},wlAdminOpenModule:{checked:false},wlLukasMaterialMode:{value:'guide'}};
 const ctx={e:id=>elements[id],mode:{value:'lukas'},mod,materialOptions:()=>{},window:{WebilangLukasPlans:P}};
 vm.createContext(ctx);vm.runInContext("let lastTemplateModule='';"+html.slice(start,end),ctx);ctx.template();
 assert.equal(elements.wlAdminLevel.value,'A2');assert.match(elements.wlAdminPlanStatus.textContent,/60 min/);
 assert.match(elements.wlAdminBrief.value,/52–60 min/);assert.match(elements.wlAdminBrief.value,/café/);
 elements.wlAdminMinutes.value='10';ctx.template();assert.match(elements.wlAdminBrief.value,/8–10 min/);assert.doesNotMatch(elements.wlAdminBrief.value,/52–60/);
 elements.wlLukasDelivery.value='independent';elements.wlAdminLevel.value='';ctx.template();assert.equal(elements.wlAdminLevel.value,'A2');assert.match(elements.wlAdminBrief.value,/8–10 min/);elements.wlLukasDelivery.value='autonomous-group';elements.wlAdminMinutes.value='60';ctx.template();assert.match(elements.wlAdminBrief.value,/52–60 min/);
});
test('live supervised stage follows the detailed lesson plan rather than generic pacing',()=>{
 const p=P.teacherPlan('jobs','B1','',60,'module');
 assert.equal(P.stageAt(p.brief,9*60),'Grammar & retrieval');
 assert.equal(P.stageAt(p.brief,42*60),'Roleplay round 2 & challenge');
 assert.equal(P.stageAt(p.brief,60*60),'Feedback & closing');
 assert.equal(P.stageAt('A freeform teacher plan',0),null);
});
