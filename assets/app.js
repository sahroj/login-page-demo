const SB_URL='https://tmhcasywotrqscdqqnqo.supabase.co';const SB_KEY='sb_publishable_c5vNwhezhKNo3N-gizo_cQ_41MJVyd1';const sb=window.supabase.createClient(SB_URL,SB_KEY);const $=id=>document.getElementById(id);async function session(){const {data}=await sb.auth.getSession();if(!data.session){location.href='login.html';return null}return data.session.user}async function logout(){await sb.auth.signOut();location.href='login.html'}function note(msg,err=false){const n=$('notice');if(n){n.textContent=msg;n.className='notice'+(err?' err':'')}}function esc(v){return String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}async function rows(user){const {data,error}=await sb.from('qr_codes').select('*').eq('user_id',user.id).order('created_at',{ascending:false});if(error)throw error;return data||[]}async function initShell(){const u=await session();if(!u)return null;const email=$('userEmail');if(email)email.textContent=u.email;const out=$('logout');if(out)out.onclick=logout;return u}async function signIn(){const email=$('email').value.trim(),password=$('password').value;if(!email||!password)return note('Email aur password enter karein.',true);const b=$('submit');b.disabled=true;const {error}=await sb.auth.signInWithPassword({email,password});b.disabled=false;if(error)return note(error.message,true);location.href='dashboard.html'}async function signUp(){const email=$('email').value.trim(),password=$('password').value;if(!email||password.length<8)return note('Valid email aur minimum 8 character password enter karein.',true);const b=$('submit');b.disabled=true;const {data,error}=await sb.auth.signUp({email,password});b.disabled=false;if(error)return note(error.message,true);if(data.session)location.href='dashboard.html';else note('Confirmation email bheja gaya hai. Email verify karke login karein.')}async function initDashboard(){const u=await initShell();if(!u)return;try{const list=await rows(u);$('total').textContent=list.length;$('recent').innerHTML=list.slice(0,5).map(x=>'<tr><td>'+esc(x.title)+'</td><td>'+esc(x.content_type)+'</td><td>'+new Date(x.created_at).toLocaleDateString()+'</td></tr>').join('')||'<tr><td colspan="3" class="empty">Abhi koi QR code nahi hai.</td></tr>'}catch(e){note(e.message,true)}}async function initHistory(){const u=await initShell();if(!u)return;try{const list=await rows(u);$('historyRows').innerHTML=list.map(x=>'<tr><td>'+esc(x.title)+'</td><td>'+esc(x.content_type)+'</td><td>'+new Date(x.created_at).toLocaleString()+'</td><td><button class="btn secondary" data-del="'+x.id+'">Delete</button></td></tr>').join('')||'<tr><td colspan="4" class="empty">No QR codes saved yet.</td></tr>';document.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{if(!confirm('Delete this QR code?'))return;const {error}=await sb.from('qr_codes').delete().eq('id',b.dataset.del).eq('user_id',u.id);if(error)return note(error.message,true);initHistory()})}catch(e){note(e.message,true)}}async function initCreate(){
 const u=await initShell();if(!u)return;
 let type='url',lastValue='';
 const buttons=[...document.querySelectorAll('[data-type]')];
 buttons.forEach(b=>b.onclick=()=>{type=b.dataset.type;buttons.forEach(x=>x.classList.toggle('active',x===b));$('ssidBox').hidden=type!=='wifi';$('contentBox').hidden=type==='wifi';note('')});
 $('save').onclick=async()=>{
  let value=$('content').value.trim();
  if(type==='wifi'){
   const ssid=$('ssid').value.trim(),pass=$('wifiPass').value;
   if(!ssid)return note('Wi-Fi name is required.',true);
   value='WIFI:T:WPA;S:'+ssid+';P:'+pass+';;';
  }
  if(!value)return note('Please enter content first.',true);
  if(type==='url'){try{new URL(value)}catch(e){return note('Enter a valid URL including https://',true)}}
  if(typeof QRCode==='undefined')return note('QR generator library did not load. Refresh the page or check your internet connection.',true);
  const preview=$('qr');preview.innerHTML='';
  try{
   new QRCode(preview,{text:value,width:240,height:240,colorDark:'#17284b',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M});
  }catch(e){preview.textContent='QR generation error: '+e.message;return note('Could not generate QR code: '+e.message,true)}
  lastValue=value;
  $('download').disabled=false;
  $('download').onclick=()=>{
   const canvas=preview.querySelector('canvas');
   const img=preview.querySelector('img');
   const url=canvas?canvas.toDataURL('image/png'):img?.src;
   if(!url)return note('QR image is not ready yet.',true);
   const a=document.createElement('a');a.href=url;a.download='qr-code.png';a.click();
  };
  note('QR generated. Saving to your account…');
  const {error}=await sb.from('qr_codes').insert({user_id:u.id,title:$('title').value.trim()||'Untitled QR',content_type:type,content:{value},foreground_color:'#17284b',background_color:'#ffffff',size:240});
  if(error)return note('QR generated, but database save failed: '+error.message,true);
  note('QR generated and saved successfully.');
 };
}