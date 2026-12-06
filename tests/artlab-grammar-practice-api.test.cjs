const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.resolve(__dirname,'../api/artlab-stock-practice.js'),'utf8');
const handler=new Function('process',src.replace('export default async function handler','async function handler')+';return handler;')({env:{}});
test('saved grammar patterns generate six reviewed tasks without AI',async()=>{for(const pattern of ["Use of comparatives for comparisons (e.g., 'better than').","Formulating sentences with 'I think' to express opinions.","Use of 'to' with verbs (e.g., 'I tell my friends to...')","Forming complete sentences with subjects and verbs","Let me introduce myself","Past Simple","Present Perfect","First conditional"]){let status,data;await handler({method:'POST',body:{pattern}},{setHeader(){},status(x){status=x;return this},json(x){data=x;return this}});assert.equal(status,200,pattern);assert.equal(data.source,'curated-grammar-template');assert.deepEqual(data.questions.map(q=>q.stage),['recognize','recognize','retrieve','retrieve','produce','produce']);}});
