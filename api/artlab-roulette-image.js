// Same-origin delivery for the eight fixed Art Lab teaching artwork sources.
 // No user-supplied upstream URL, redirects, cookies or credentials.
 const sources=Object.freeze([
  "https://walker-col.imgix.net/wac_7141.tif?dpr=1.5&fit=max&fm=jpg&h=1050&w=1440",
  "https://hips.hearstapps.com/hmg-prod/images/tcx060124wgopnikessay-002-664e0b51e361b.jpg?resize=980%3A%2A",
  "https://admin.hungermag.com/app/uploads/2019/02/Dorothea-Tanning-Eine-Kleine-Nachtmusik-1943.jpg",
  "https://im2.kommersant.ru/Issues.photo/OGONIOK/2016/035/KOG_116674_00002_2_t214_224252.jpg",
  "https://cdn.sanity.io/images/2weebpkl/production/5f058ab723d0152379f3ba0e79c0c0eb91f4ef5d-2500x1407.jpg?w=1200",
  "https://cdn.prod.website-files.com/689dc29455dbd16c46eb50be/6a2a3335a11016d5d68d24a7_6a2a331516e60b1a80842375_photo.webp",
  "https://uploads0.wikiart.org/images/joan-miro/not_detected_227966.jpg!Large.jpg",
  "https://news.artnet.com/app/news-upload/2026/04/lichtenstein-1964-nurse-christies-2048x1651.jpg"
]);
 const MAX=6*1024*1024;
 module.exports=async function handler(req,res){
  if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).end();}
  const id=req.query?.id;
  if(typeof id!=='string'||!/^[0-7]$/.test(id))return res.status(404).end();
  try{
   const response=await fetch(sources[Number(id)],{redirect:'error',signal:AbortSignal.timeout(9000),headers:{Accept:'image/jpeg,image/png,image/webp,image/gif'}});
   const type=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
   if(!response.ok||!['image/jpeg','image/png','image/webp','image/gif'].includes(type)||!response.body||Number(response.headers.get('content-length'))>MAX){await response.body?.cancel();return res.status(502).end();}
   const reader=response.body.getReader(),chunks=[];let size=0;
   while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX){await reader.cancel();return res.status(502).end();}chunks.push(Buffer.from(value));}
   if(!size)return res.status(502).end();
   res.setHeader('Content-Type',type);res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','public, max-age=3600, s-maxage=86400, stale-while-revalidate=3600');return res.status(200).send(Buffer.concat(chunks));
  }catch{return res.status(502).end();}
 };
