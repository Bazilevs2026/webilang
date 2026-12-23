const roles={admin:'Administrator',partner:'Business Partner',developer:'Developer',teacher:'Teacher (limited)',methodologist:'Methodologist (limited)'};
export async function mountTeamAccess(db){
 const {data:me}=await db.rpc('webilang_team',{p_action:'me'});
 if(me?.role!=='owner')return;
 const root=document.createElement('section');root.className='card';root.id='team-access';
 root.innerHTML='<h2>Team &amp; Access</h2><p class="muted">Invite team members using their own email. Only the owner can manage access.</p><form id="team-invite"><div class="kp-grid"><div><label for="team-email">Email address</label><input id="team-email" type="email" required maxlength="254" placeholder="name@example.com"></div><div><label for="team-role">Role</label><select id="team-role"></select></div></div><p class="muted" id="team-role-help">Limited roles can explore modules but cannot view private student records.</p><button type="submit">Send invitation</button></form><p id="team-status" role="status" aria-live="polite"></p><div id="team-copy" hidden><button type="button" class="secondary">Copy invitation link</button></div><h3>Team members</h3><div class="scroll"><table><thead><tr><th>Email</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead><tbody id="team-members"></tbody></table></div>';
 document.querySelector('#admin > .card').after(root);
 const nav=document.createElement('a');nav.href='#team-access';nav.textContent='Team & Access';nav.style.cssText='display:inline-block;background:#eaf4f1;color:#195e52;padding:11px 17px;border-radius:11px;text-decoration:none;font-weight:750';document.querySelector('#admin > .card p[style]').append(nav);
 const $=id=>root.querySelector('#'+id), form=$('team-invite'), status=$('team-status'), select=$('team-role'), email=$('team-email'), tbody=$('team-members');
 const labels=(s,v)=>{for(const key of ['partner','developer','teacher','methodologist','admin']){const o=document.createElement('option');o.value=key;o.textContent=roles[key];s.append(o)}s.value=v};
 labels(select,'partner');
 select.addEventListener('change',()=>{$('team-role-help').textContent=select.value==='admin'?'Full school access, including private student records and teaching tools. Only grant to trusted staff.':'Limited access: public modules and team workspace. Private student records and teacher administration remain unavailable.'});
 const note=(s)=>{status.textContent=s};
 const copy=$('team-copy');copy.querySelector('button').onclick=async()=>{try{await navigator.clipboard.writeText(location.origin+'/webilang-global/team.html');note('Invitation link copied. Only the invited verified email can accept it.')}catch{note('Share this link: '+location.origin+'/webilang-global/team.html')}};
 async function rpc(action,e,r){const {data,error}=await db.rpc('webilang_team',{p_action:action,p_email:e||null,p_role:r||null});if(error)throw Error(error.message);return data}
 async function send(e){const {data}=await db.auth.getSession();if(!data.session)throw Error('Sign in again');const resp=await fetch('/api/webilang-team',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify({email:e})});const result=await resp.json();if(!resp.ok||!result.sent)throw Error(result.error||'Email could not be sent')}
 function btn(text,fn){const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=text;b.style.margin='4px';b.onclick=async()=>{b.disabled=true;try{await fn()}catch(err){note(err.message)}finally{b.disabled=false}};return b;}
 function cell(tr,v){const td=document.createElement('td');if(v instanceof Node)td.append(v);else td.textContent=v;tr.append(td);return td}
 async function refresh(){
  const data=await rpc('list');tbody.replaceChildren();
  let owner=document.createElement('tr');cell(owner,data.owner);cell(owner,'Owner');cell(owner,'Active');cell(owner,'Protected');tbody.append(owner);
  for(const m of data.members||[]){
   const tr=document.createElement('tr');cell(tr,m.email);const choice=document.createElement('select');labels(choice,m.role);choice.disabled=!['pending','active'].includes(m.status);cell(tr,choice);cell(tr,m.status[0].toUpperCase()+m.status.slice(1));const actions=cell(tr,'');
   if(['pending','active'].includes(m.status))actions.append(btn('Save role',async()=>{if(choice.value==='admin'&&m.role!=='admin'&&!confirm('Grant full access to private student records and teaching tools?'))return;await rpc('change',m.email,choice.value);await refresh();note('Role updated.')}));
   if(m.status==='pending')actions.append(btn('Resend email',async()=>{try{await send(m.email);note('Invitation email accepted for delivery.')}catch(e){copy.hidden=false;note('Invitation saved. '+e.message+' You can copy the link.')}}));
   if(['revoked','expired'].includes(m.status))actions.append(btn('Invite again',async()=>{if(m.role==='admin'&&!confirm('Invite as full administrator?'))return;await invite(m.email,m.role)}));
   if(m.status!=='revoked')actions.append(btn('Revoke access',async()=>{if(!confirm('Revoke '+m.email+' access?'))return;await rpc('revoke',m.email);await refresh();note('Team access revoked.')}));
   tbody.append(tr);
  }
 }
 async function invite(e,r){await rpc('invite',e,r);copy.hidden=false;try{await send(e);note('Invitation email accepted for delivery. The member must sign in and accept it.')}catch(err){note('Invitation saved, but email was not sent: '+err.message+'. Copy the invitation link to share manually.')}await refresh();}
 form.addEventListener('submit',async e=>{e.preventDefault();if(!form.reportValidity())return;if(select.value==='admin'&&!confirm('This gives full access to private student records and school administration. Continue?'))return;const b=form.querySelector('button');b.disabled=true;note('Creating invitation…');try{await invite(email.value.trim(),select.value);email.value=''}catch(err){note(err.message)}finally{b.disabled=false}});
 try{await refresh();if(location.hash==='#team-access')root.scrollIntoView({block:'start'});}catch(e){note('Team access unavailable: '+e.message)}
}
