/* Lossless encoding of existing signed invitations; server receives the original full HMAC and payload. */
(function(root){
 'use strict';
 const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
 function encode(bytes){let out='',v=0,bits=0;for(const b of bytes){v=(v<<8)|b;bits+=8;while(bits>=6){bits-=6;out+=alphabet[(v>>>bits)&63];}}if(bits)out+=alphabet[(v<<(6-bits))&63];return out;}
 function decode(s){if(typeof s!=='string'||!s.length||s.length%4===1||!/^[A-Za-z0-9_-]+$/.test(s))throw Error('Invalid base64url');let a=[],v=0,bits=0;for(const c of s){v=(v<<6)|alphabet.indexOf(c);bits+=6;if(bits>=8){bits-=8;a.push((v>>>bits)&255);}}const b=Uint8Array.from(a);if(encode(b)!==s)throw Error('Non-canonical encoding');return b;}
 function uuidBytes(s){return Uint8Array.from(s.replace(/-/g,'').match(/../g).map(x=>parseInt(x,16)));}
 function uuidString(a){const h=Array.from(a,x=>x.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);}
 const ascii=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
 const string=a=>Array.from(a,c=>String.fromCharCode(c)).join('');
 function packLegacy(invite){
  try{
   if(typeof invite!=='string'||invite.length>1000)return null;
   const parts=invite.split('.');if(parts.length!==2)return null;const p=JSON.parse(string(decode(parts[0]))),sig=decode(parts[1]);
   if(!uuid.test(p.m)||!uuid.test(p.h)||!Number.isInteger(p.e)||p.e<0||p.e>0xffffffff||sig.length!==32)return null;
   const r=p.r===undefined?0:p.r,t=p.t===undefined?0:p.t;
   if(![0,1,2].includes(r)||![0,1].includes(t)||(!r&&t))return null;
   const bytes=new Uint8Array(70);bytes[0]=1;bytes[1]=r|(t<<2);bytes.set(uuidBytes(p.m),2);bytes.set(uuidBytes(p.h),18);new DataView(bytes.buffer).setUint32(34,p.e);bytes.set(sig,38);
   const compact=encode(bytes);return unpackLegacy(compact)===invite?compact:null;
  }catch{return null;}
 }
 function unpackLegacy(compact){
  try{
   if(typeof compact!=='string'||compact.length!==94)return null;const b=decode(compact);
   if(b.length!==70||b[0]!==1||![0,1,2,5,6].includes(b[1]))return null;
   const r=b[1]&3,t=(b[1]>>>2)&1;
   const p={m:uuidString(b.slice(2,18)),e:new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(34),h:uuidString(b.slice(18,34)),...(r?{r,t}:{})};
   return encode(ascii(JSON.stringify(p)))+'.'+encode(b.slice(38));
  }catch{return null;}
 }
 function pack(invite){
  const legacy=packLegacy(invite);if(legacy)return legacy;
  try{
   if(typeof invite!=='string'||invite.length>1000)return null;
   const parts=invite.split('.');if(parts.length!==2)return null;const p=JSON.parse(string(decode(parts[0]))),sig=decode(parts[1]);
   if(!uuid.test(p.m)||!uuid.test(p.h)||!Number.isInteger(p.e)||p.e<0||p.e>0xffffffff||sig.length!==32)return null;
   const r=p.r===undefined?0:p.r,t=p.t===undefined?0:p.t,hasT=p.t!==undefined,cc=p.c===1,tutor=p.c===2;
   if(![0,1,2].includes(r)||![0,1].includes(t)||p.r===0||p.c!==undefined&&!cc&&!tutor||cc&&!/^wl_cc_[0-9a-f]{16}$/.test(p.cp||'')||!cc&&p.cp!==undefined)return null;
   const bytes=new Uint8Array(cc?78:70);bytes[0]=2;bytes[1]=r|(hasT?4:0)|(t?8:0)|(cc?16:0)|(tutor?32:0);bytes.set(uuidBytes(p.m),2);bytes.set(uuidBytes(p.h),18);new DataView(bytes.buffer).setUint32(34,p.e);bytes.set(sig,38);
   if(cc)bytes.set(Uint8Array.from(p.cp.slice(6).match(/../g).map(x=>parseInt(x,16))),70);
   const compact=encode(bytes);return unpack(compact)===invite?compact:null;
  }catch{return null;}
 }
 function unpack(compact){
  const legacy=unpackLegacy(compact);if(legacy)return legacy;
  try{
   if(typeof compact!=='string'||![94,104].includes(compact.length))return null;
   const b=decode(compact),f=b[1],r=f&3,hasT=!!(f&4),t=!!(f&8),cc=!!(f&16),tutor=!!(f&32);
   if(b[0]!==2||f&192||cc&&tutor||r===3||t&&!hasT||b.length!==(cc?78:70))return null;
   const p={m:uuidString(b.slice(2,18)),e:new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(34),h:uuidString(b.slice(18,34)),...(cc?{c:1,cp:'wl_cc_'+Array.from(b.slice(70),x=>x.toString(16).padStart(2,'0' )).join('')}:tutor?{c:2}:{}),...(r?{r}:{}),...(hasT?{t:t?1:0}:{})};
   return encode(ascii(JSON.stringify(p)))+'.'+encode(b.slice(38,70));
  }catch{return null;}
 }
 function shortLink(origin,code){return typeof code==='string'&&/^[A-Za-z0-9_-]{22}$/.test(code)?origin+'/j/'+code:null;}
 function link(origin,invite,topic){
  const code=pack(invite);
  return origin+(code?'/join?i='+code:'/webilang-global/webilang-classroom.html?invite='+encodeURIComponent(invite))+(!code||topic!=='English conversation'?'&'+(code?'t':'topic')+'='+encodeURIComponent(topic):'');
 }
 const api={pack,unpack,link,shortLink};if(typeof module!=='undefined')module.exports=api;else root.WebilangInvite=api;
})(typeof window!=='undefined'?window:null);
