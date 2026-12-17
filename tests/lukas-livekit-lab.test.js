const assert=require('node:assert/strict');
const test=require('node:test');
const handler=require('../api/lukas-livekit-lab.js');
const {jwt,invite,unpack,lesson}=handler._test;
const c={key:'test-key',secret:'test-secret'};
const room='wl-lukas-lab-'+ 'a'.repeat(32), id='learner-'+ 'b'.repeat(32);
test('private invitation is room-bound and tamper-resistant',()=>{
 const claim={v:1,room,id,exp:Date.now()+10000},t=invite(c,claim);
 assert.deepEqual(unpack(c,t),claim);
 assert.equal(unpack(c,t+'.x'),null);
 assert.equal(unpack(c,t.slice(0,-1)+(t.endsWith('a')?'b':'a')),null);
 assert.equal(unpack(c,invite(c,{...claim,room:'production'})),null);
 assert.equal(unpack(c,invite(c,{...claim,exp:Date.now()-1})),null);
});
test('student token scoped to one room, no admin grant',()=>{
 const t=jwt(c,{roomJoin:true,room,canPublish:true,canSubscribe:true},id,'Nick');
 const p=JSON.parse(Buffer.from(t.split('.')[1],'base64url'));
 assert.equal(p.video.room,room);assert.equal(p.video.roomAdmin,undefined);
 assert.ok(p.exp-p.nbf<=65);
});
test('all durations generate detailed plans and reject invalid input',()=>{
 for(const minutes of [10,20,40,60]){const p=lesson({module:'art-lab',level:'B1',minutes});assert.equal(p.minutes,minutes);assert.ok(p.topic);assert.ok(p.brief.length>200);assert.ok(p.stages.length>=5);assert.match(p.stages.at(-1),new RegExp('–'+minutes+' min'));}
 assert.throws(()=>lesson({module:'art-lab',level:'B1',minutes:100}));
});
test('multi-engine choices opt-in and allowlisted',()=>{
 const {voiceEngine}=handler._test;const old=process.env.LIVEKIT_LAB_MULTI_ENGINE;
 try{delete process.env.LIVEKIT_LAB_MULTI_ENGINE;assert.equal(voiceEngine(),'openai');assert.throws(()=>voiceEngine('qwen-3.8'));process.env.LIVEKIT_LAB_MULTI_ENGINE='1';for(const engine of ['openai','openai-mini','qwen-3.8','qwen-3.5'])assert.equal(voiceEngine(engine),engine);assert.throws(()=>voiceEngine('attacker-url'));}finally{if(old===undefined)delete process.env.LIVEKIT_LAB_MULTI_ENGINE;else process.env.LIVEKIT_LAB_MULTI_ENGINE=old;}
});
