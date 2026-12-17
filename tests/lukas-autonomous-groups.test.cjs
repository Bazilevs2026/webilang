const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const crypto=require('node:crypto');
const P=require('../lib/lukas-universal-plans');
const source=fs.readFileSync(require.resolve('../api/webilang-rtk.js'),'utf8');
const ids=[crypto.randomUUID(),crypto.randomUUID(),crypto.randomUUID()];
function setup(){
 const calls=[];
 const ctx={crypto,universalPlans:P,process:{env:{}},classroomTeacher:async()=>({status:200}),lukasDirectConfigIssues:()=>[],safeName:n=>n,participantWindow:x=>x,aiProof:x=>x,
 cfPost:async(path,body)=>{calls.push({path,body});return path==='/meetings'?{id:'one-meeting'}:{id:body.name,token:'token-'+body.name};},
 aiRpc:async(req,fn,b)=>{calls.push({fn,b});return {status:200,data:b.p_emails.map((email,i)=>({email,invite:ids[i]}))};},
 lukasGuestRpc:async(fn,b)=>{calls.push({fn,b});if(fn.endsWith('supported')||fn.endsWith('attach')||fn.endsWith('release'))return {status:200,data:true};return {status:200,data:{status:b.p_activate?'active':'ready',coordinator:b.p_invite===ids[0],meeting:'one-meeting',host:'Nick',group:'group',expires:Math.floor(Date.now()/1000)+3600,topic:'Jobs',module:'jobs',brief:'0–3 min · Warm-up',level:'A2',language:'en',minutes:60,size:3}};}};
 vm.createContext(ctx);
 vm.runInContext(source.slice(source.indexOf('async function scheduleLukasGroup('),source.indexOf('async function scheduleLukas(',source.indexOf('async function scheduleLukasGroup('))),ctx);
 return {ctx,calls};
}
function response(){return {status(n){this.code=n;return this;},json(data){this.data=data;return this;}};}
test('three students receive unique invitations to one group meeting',async()=>{
 const {ctx,calls}=setup(),res=response();
 await ctx.scheduleLukasGroup({},res,{emails:['a@example.com','b@example.com','c@example.com'],module:'jobs',level:'A2',minutes:60,startMode:'immediate',timezone:'UTC'});
 assert.equal(res.code,200);assert.equal(calls.filter(c=>c.path==='/meetings').length,1);assert.equal(calls.find(c=>c.fn==='webilang_lukas_group_schedule').b.p_meeting,'one-meeting');
 assert.equal(new Set(res.data.results.map(x=>x.link)).size,3); assert.ok(res.data.results.every(x=>x.link.includes('?mode=ai&group=')));assert.equal(res.data.accepted,false);
});
test('only coordinator gets AI proof; students join the same meeting',async()=>{
 const {ctx,calls}=setup(),a=response(),b=response(),c=response();
 await ctx.accessLukasGroup({},a,{id:ids[0],name:'Nick',action:'activateLukasGroup',consent:true});
 await ctx.accessLukasGroup({},b,{id:ids[1],name:'Olga',action:'activateLukasGroup',consent:true});
 assert.equal(a.code,200);assert.equal(a.data.aiLesson.group,true);assert.equal(a.data.aiLesson.member,ids[0]);assert.equal(b.data.aiLesson,null);assert.equal(b.data.hostId,'Nick');
 assert.equal(calls.filter(x=>x.path==='/meetings/one-meeting/participants').length,2);
 await ctx.accessLukasGroup({},c,{id:ids[2],name:'No consent',action:'activateLukasGroup',consent:false});assert.equal(c.code,400);assert.equal(calls.filter(x=>x.path==='/meetings/one-meeting/participants').length,2);
});
test('both supervised and autonomous delivery remain selectable',()=>{
 const html=fs.readFileSync(require.resolve('../webilang-global/webilang-classroom.html'),'utf8');
 assert.match(html,/<option value="supervised" selected>Supervised · teacher joins/);
 assert.match(html,/<option value="autonomous-group">Autonomous group/);
});
test('avatar startup failure cannot end group and uses audio fallback',()=>{
 const js=fs.readFileSync(require.resolve('../webilang-global/webilang-classroom-kostya.js'),'utf8');
 const start=js.slice(js.indexOf('async function privateStart'),js.indexOf('function leadMessage'));
 assert.match(start,/avatar=groupVoiceFallback\(\)/);
 assert.doesNotMatch(start,/setTimeout\(\(\)=>void el\('leave'\)/);
 assert.match(start,/group room remains open/i);
});
test('same-browser rejoin requires matching key, guest role and bounded retries',()=>{
 const sql=fs.readFileSync(require.resolve('../supabase/lukas-group-guest-rejoin.sql'),'utf8');
 assert.match(sql,/m.claim_key is distinct from p_key/);
 assert.match(sql,/g.coordinator=p_invite/);
 assert.match(sql,/m.rejoins>=3/);
 const html=fs.readFileSync(require.resolve('../webilang-global/webilang-classroom.html'),'utf8');
 assert.match(html,/scheduledGroup&&b.status==='rejoin'/);
 assert.match(html,/privateAI&&!scheduledGroup&&!e.persisted/);
});

test('group student leave is separate from tutor finish and opens the full plan',()=>{
 const html=fs.readFileSync(require.resolve('../webilang-global/webilang-classroom.html'),'utf8');
 const js=fs.readFileSync(require.resolve('../webilang-global/webilang-classroom-kostya.js'),'utf8');
 const sql=fs.readFileSync(require.resolve('../supabase/lukas-group-leave-rejoin.sql'),'utf8');
 assert.match(html,/\$\('leave'\)\.onclick=\(\)=>leaveRoom\(false\)/);
 assert.match(html,/Leave classroom/);
 assert.match(html,/scheduledGroup&&!finished/);
 assert.match(html,/action:'pauseLukasGroup'/);
 assert.match(html,/function shareGroupLessonPlan/);assert.match(html,/groupPlanShared=true;groupSignalLast=0;showSharedGroupPlan/);assert.match(js,/current.warmupDone=true;if\(scheduledGroup\)\{shareGroupLessonPlan\(\)/);assert.doesNotMatch(html,/Waiting for classmates · Lukas starts when another student joins or after one minute/);
 assert.match(html,/groupPlanShown=true/);
 assert.match(js,/endLead\('Lesson finished\.'\);void leaveRoom\(true\)/);
 assert.match(sql,/now\(\)>=g.expires_at-interval '4 minutes'/);
 assert.match(sql,/g.host_id=p_host/);
});

test('group email batch retries only temporarily rejected recipient without creating a second room',async()=>{
 const {ctx,calls}=setup(),res=response(),attempts=new Map();
 ctx.process.env={SMTP_HOST:'smtp.example.invalid',SMTP_PORT:'465',SMTP_USER:'sender@example.invalid',SMTP_PASSWORD:'test-only'};
 ctx.setTimeout=fn=>{fn();return 0;};
 let transportConfig;
 ctx.require=name=>{assert.equal(name,'nodemailer');return {createTransport:cfg=>{transportConfig=cfg;return {close(){},async sendMail(message){const n=(attempts.get(message.to)||0)+1;attempts.set(message.to,n);if(message.to==='b@example.com'&&n===1){const err=Error('Temporary reject');err.responseCode=451;throw err;}return {accepted:[message.to]};}};}};};
 await ctx.scheduleLukasGroup({},res,{emails:['a@example.com','b@example.com','c@example.com'],module:'jobs',level:'A2',minutes:20,startMode:'immediate',timezone:'UTC'});
 assert.equal(res.code,200);assert.equal(res.data.accepted,true);
 assert.equal(transportConfig.pool,true);assert.equal(transportConfig.maxConnections,1);
 assert.equal(calls.filter(c=>c.path==='/meetings').length,1);
 assert.equal(attempts.get('a@example.com'),1);assert.equal(attempts.get('b@example.com'),2);assert.equal(attempts.get('c@example.com'),1);
 assert.equal(new Set(res.data.results.map(x=>x.link)).size,3);
});
