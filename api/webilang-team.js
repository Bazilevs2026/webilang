const nodemailer=require('nodemailer');
const AUTH_URL='https://molfznxvxuhuaklyfmmc.supabase.co';
const KEY='sb_publishable_m4NmBJBx8Lnibu69Vwd1mQ_C5iPw0bI';
const names={admin:'Administrator',partner:'Business Partner',developer:'Developer',teacher:'Teacher (limited)',methodologist:'Methodologist (limited)'};
module.exports=async function(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'POST required'});
 const auth=String(req.headers.authorization||'');
 if(!/^Bearer [A-Za-z0-9._-]{20,8192}$/i.test(auth))return res.status(401).json({error:'Sign in again'});
 const {SMTP_HOST,SMTP_PORT,SMTP_USER,SMTP_PASSWORD}=process.env;
 if(!SMTP_HOST||!SMTP_USER||!SMTP_PASSWORD||!['465','587'].includes(SMTP_PORT))return res.status(503).json({error:'Email service is not configured'});
 const domain=process.env.VERCEL_BRANCH_URL||'webilang-git-test-qwen-webilang.vercel.app';
 if(!/^[a-z0-9-]+\.vercel\.app$/i.test(domain))return res.status(503).json({error:'Invitation URL unavailable'});
 try{
  const body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
  const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
  if(email.length>254||!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email))return res.status(400).json({error:'Enter one valid email'});
  const check=await fetch(AUTH_URL+'/rest/v1/rpc/webilang_team',{method:'POST',headers:{apikey:KEY,Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify({p_action:'mail',p_email:email}),signal:AbortSignal.timeout(10000)});
  const invite=await check.json();
  if(!check.ok||invite.email!==email||!names[invite.role])return res.status(check.status===401||check.status===403?check.status:409).json({error:'Email not authorized, invitation expired, or resend limit reached'});
  const transport=nodemailer.createTransport({host:SMTP_HOST,port:Number(SMTP_PORT),secure:SMTP_PORT==='465',requireTLS:SMTP_PORT==='587',auth:{user:SMTP_USER,pass:SMTP_PASSWORD},connectionTimeout:8000,greetingTimeout:8000,socketTimeout:15000,tls:{minVersion:'TLSv1.2'}});
  const link='https://'+domain+'/webilang-global/team.html';
  const delivery=await transport.sendMail({from:{name:'Webilang',address:SMTP_USER},to:email,subject:'You are invited to the Webilang team',text:['Hello!','','You have been invited to join Webilang as '+names[invite.role]+'.','','Open '+link+' and sign in using this email address. Accept the invitation within seven days.','','Webilang'].join('\n'),disableFileAccess:true,disableUrlAccess:true});
  if(!delivery.accepted?.length)return res.status(502).json({error:'Email provider did not accept message'});
  return res.status(200).json({sent:true});
 }catch(e){console.error('Team invitation failed',String(e?.code||'UNKNOWN'));return res.status(502).json({error:'Email could not be sent. Share the link manually.'})}
};
