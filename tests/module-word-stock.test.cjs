const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../student-memory/word-stock.js'),'utf8');
const {readWords,insertWord,deleteWord}=new Function(src.replace(/export /g,'')+'\nreturn {readWords,insertWord,deleteWord};')();
function fixture(){
 const rows=[['1','u1','AI C1','sentient'],['2','u1','Art Lab','sentient'],['3','u1','Jobs & Money A2','job'],['4','u2','AI C1','private'],['5','u1','Russian Unscripted','слово']].map(([id,user_id,module,word])=>({id,user_id,module,kind:'memory_note',content:{type:'words',item:{word}}}));
 const db={from(table){assert.equal(table,'student_learning_entries');let predicates=[],action='read',payload;const q={select(){return q},eq(k,v){predicates.push(r=>r[k]===v);return q},contains(k,v){predicates.push(r=>Object.entries(v).every(([key,val])=>r[k]?.[key]===val));return q},order(){return q},range(){return q},delete(){action='delete';return q},insert(v){action='insert';payload=v;return q},single(){return q},then(resolve,reject){try{let data=rows.filter(r=>predicates.every(p=>p(r)));if(action==='delete')for(const r of data)rows.splice(rows.indexOf(r),1);if(action==='insert'){data={id:String(rows.length+10),...payload};rows.push(data);}return Promise.resolve({data,error:null}).then(resolve,reject);}catch(e){return Promise.reject(e).then(resolve,reject)}}};return q;}};
 return {db,rows};
}
test('read is restricted to account AND module, same word may exist independently',async()=>{const {db}=fixture();assert.deepEqual((await readWords(db,'u1','AI C1')).map(r=>r.id),['1']);assert.deepEqual((await readWords(db,'u1','Art Lab')).map(r=>r.id),['2']);assert.deepEqual((await readWords(db,'u2','AI C1')).map(r=>r.id),['4']);await assert.rejects(readWords(db,'u1'),/explicit module/);});
test('deleting an id through another module cannot erase it',async()=>{const {db,rows}=fixture();await deleteWord(db,'u1','AI C1','2');await deleteWord(db,'u1','AI C1','4');assert.equal(rows.length,5);await deleteWord(db,'u1','AI C1','1');assert.equal(rows.length,4);assert.ok(rows.some(r=>r.id==='2'));});
test('word inserts retain the explicit module',async()=>{const {db}=fixture();const row=await insertWord(db,'u1','AI C1','underpin');assert.equal(row.module,'AI C1');assert.equal(row.content.item.source,'AI C1');assert.equal((await readWords(db,'u1','Art Lab')).length,1);});
