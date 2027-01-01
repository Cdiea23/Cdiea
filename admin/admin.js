/* CDIEA Admin Studio. Use only the Supabase anon/public key here. Never expose service_role. */
const SUPABASE_URL='https://iwsysjsfuacvkagunodg.supabase.co';
const SUPABASE_ANON_KEY='sb_publishable_Bh-hnU-t3i-ljGmTnyY__Q_6UcTG7uQ';
const IMAGE_BUCKET='portfolio-images';
const VIDEO_BUCKET='portfolio-videos';
const MAX_IMAGE_BYTES=12*1024*1024;
const MAX_VIDEO_BYTES=500*1024*1024;
const $=id=>document.getElementById(id);
let client=null,currentUser=null;
const labels={'graphic-design':'Graphic Designs','banner':'Banner Designs','social-post':'Social Posts','thumbnail':'Thumbnail Designs','logo':'Logo Designs','book-cover':'Book Cover Designs','packaging':'Packaging Designs','edited-video':'Edited Videos'};
function message(id,text,isError=false){const node=$(id);node.textContent=text;node.style.color=isError?'#ff8585':''}
function safeName(name){return name.toLowerCase().replace(/[^a-z0-9._-]+/g,'-').replace(/^-+|-+$/g,'')||'upload'}
function configured(){return SUPABASE_URL.startsWith('https://')&&SUPABASE_ANON_KEY.length>20&&!SUPABASE_ANON_KEY.includes('PASTE_')}
function showDashboard(user){currentUser=user;$('loginPanel').classList.add('hidden');$('dashboard').classList.remove('hidden');$('logoutBtn').classList.remove('hidden');$('accountLabel').textContent=user.email||'';loadItems()}
async function checkAdmin(user){const {data,error}=await client.from('admin_users').select('id').eq('id',user.id).maybeSingle();if(error)throw error;if(!data)throw new Error('This account is not registered as an admin.')}
async function start(){if(!configured()){message('loginMessage','Supabase setup is incomplete.',true);return}client=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY);const {data:{session}}=await client.auth.getSession();if(session?.user){try{await checkAdmin(session.user);showDashboard(session.user)}catch(e){await client.auth.signOut();message('loginMessage',e.message,true)}}}
$('loginForm').addEventListener('submit',async e=>{e.preventDefault();if(!configured())return message('loginMessage','Supabase setup is incomplete.',true);client=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY);message('loginMessage','Signing in…');const {data,error}=await client.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});if(error)return message('loginMessage',error.message,true);try{await checkAdmin(data.user);message('loginMessage','');showDashboard(data.user)}catch(err){await client.auth.signOut();message('loginMessage',err.message,true)}});
$('logoutBtn').addEventListener('click',async()=>{if(client)await client.auth.signOut();currentUser=null;$('dashboard').classList.add('hidden');$('loginPanel').classList.remove('hidden');$('logoutBtn').classList.add('hidden')});
function syncUploadFields(){const isVideo=$('category').value==='edited-video';const isBook=$('category').value==='book-cover';$('imageField').classList.toggle('hidden',isVideo);$('videoField').classList.toggle('hidden',!isVideo);$('imageFile').required=!isVideo;$('videoFile').required=isVideo;$('imageFile').multiple=isBook;$('imageHelp').textContent=isBook?'Select 1–4 images. The first selected image becomes the cover; the others open in the same gallery.':'Choose one image. Keep it within 12 MB.';$('imageFile').value='';$('videoFile').value=''}
$('category').addEventListener('change',syncUploadFields);syncUploadFields();
async function uploadStorage(bucket,path,file){const {error}=await client.storage.from(bucket).upload(path,file,{upsert:false,contentType:file.type,cacheControl:'3600'});if(error)throw error;return path}
async function removeStorage(bucket,paths){const clean=[...new Set(paths.filter(Boolean))];if(!clean.length)return;const {error}=await client.storage.from(bucket).remove(clean);if(error)console.warn('Storage cleanup failed:',error.message)}
$('uploadForm').addEventListener('submit',async e=>{
 e.preventDefault();if(!client||!currentUser)return;
 const category=$('category').value,isVideo=category==='edited-video',isBook=category==='book-cover';
 const files=isVideo?[$('videoFile').files[0]].filter(Boolean):Array.from($('imageFile').files||[]);
 if(!files.length)return message('uploadMessage',isVideo?'Choose an MP4 video first.':'Choose at least one image first.',true);
 if(isBook&&(files.length<1||files.length>4))return message('uploadMessage','Book Cover projects need 1 to 4 images.',true);
 if(isVideo&&(!files[0].name.toLowerCase().endsWith('.mp4')||files[0].type!=='video/mp4'))return message('uploadMessage','Please choose an MP4 video file.',true);
 for(const file of files){if(isVideo&&file.size>MAX_VIDEO_BYTES)return message('uploadMessage','Video must be 500 MB or smaller.',true);if(!isVideo&&(!file.type.startsWith('image/')||file.size>MAX_IMAGE_BYTES))return message('uploadMessage','Each image must be a valid image file of 12 MB or smaller.',true)}
 const button=$('uploadButton');button.disabled=true;button.textContent='Uploading…';const uploaded=[];
 try{
  message('uploadMessage',isVideo?'Uploading video…':`Uploading ${files.length} image${files.length===1?'':'s'}…`);
  const galleryId=isBook?crypto.randomUUID():null;const base=`${currentUser.id}/${Date.now()}`;const records=[];
  for(let i=0;i<files.length;i++){
   const file=files[i],bucket=isVideo?VIDEO_BUCKET:IMAGE_BUCKET,path=`${base}-${i+1}-${safeName(file.name)}`;
   await uploadStorage(bucket,path,file);uploaded.push({bucket,path});
   records.push({category,title:$('title').value.trim(),caption:$('caption').value.trim(),image_path:isVideo?null:path,video_path:isVideo?path:null,sort_order:(Number($('sortOrder').value)||0)+i,alignment:$('alignment').value,display_size:$('displaySize').value,is_visible:$('visible').checked,gallery_id:galleryId,gallery_cover:i===0});
  }
  const {error}=await client.from('portfolio_items').insert(records);if(error)throw error;
  $('uploadForm').reset();$('visible').checked=true;$('displaySize').value='medium';$('alignment').value='center';$('sortOrder').value='0';syncUploadFields();
  message('uploadMessage',isVideo?'Video uploaded successfully.':isBook?`Book gallery uploaded successfully (${files.length} images).`:'Image uploaded successfully.');await loadItems();
 }catch(err){await Promise.all([removeStorage(IMAGE_BUCKET,uploaded.filter(x=>x.bucket===IMAGE_BUCKET).map(x=>x.path)),removeStorage(VIDEO_BUCKET,uploaded.filter(x=>x.bucket===VIDEO_BUCKET).map(x=>x.path))]);message('uploadMessage',err.message||'Upload failed.',true)}
 finally{button.disabled=false;button.textContent='Upload item'}
});
function createButton(text,kind,handler){const b=document.createElement('button');b.type='button';b.className='button quiet'+(kind==='danger'?' danger':'');b.textContent=text;b.addEventListener('click',handler);return b}
async function loadItems(){if(!client)return;$('items').innerHTML='<p class="muted">Loading…</p>';const {data,error}=await client.from('portfolio_items').select('*').order('sort_order',{ascending:true}).order('created_at',{ascending:false});if(error){$('items').textContent=error.message;return}if(!data?.length){$('items').innerHTML='<p class="muted">No portfolio items yet. Upload your first project above.</p>';return}
 const groups=new Map();for(const item of data){const key=item.gallery_id||`single-${item.id}`;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(item)}$('items').innerHTML='';
 for(const group of groups.values()){
  group.sort((a,b)=>(a.gallery_cover===false?1:0)-(b.gallery_cover===false?1:0));const item=group[0],isVideo=!!item.video_path,isGallery=!!item.gallery_id;const card=document.createElement('article');card.className='item';
  if(isVideo){const video=document.createElement('video');video.className='item-preview video';video.controls=true;video.preload='metadata';const {data:url}=await client.storage.from(VIDEO_BUCKET).createSignedUrl(item.video_path,3600);if(url?.signedUrl)video.src=url.signedUrl;card.append(video)}else{const img=document.createElement('img');img.className='item-preview';img.alt=item.title||item.category;const {data:url}=await client.storage.from(IMAGE_BUCKET).createSignedUrl(item.image_path,3600);if(url?.signedUrl)img.src=url.signedUrl;card.append(img)}
  const info=document.createElement('div');info.className='item-info';const kind=document.createElement('span');kind.className='item-kind';kind.textContent=labels[item.category]||item.category;const heading=document.createElement('h3');heading.textContent=item.title||'Untitled project';const detail=document.createElement('p');detail.textContent=`${isGallery?`${group.length} gallery images · `:''}Order ${item.sort_order} · ${item.is_visible?'Visible':'Hidden'}${item.caption?' · '+item.caption:''}`;info.append(kind,heading,detail);card.append(info);
  const actions=document.createElement('div');actions.className='item-actions';actions.append(createButton(item.is_visible?'Hide':'Show','',()=>updateGroup(group,{is_visible:!item.is_visible})),createButton('Change order','',async()=>{const value=prompt('Enter display order number:',String(item.sort_order));if(value!==null&&Number.isFinite(Number(value)))await updateGroup(group,{sort_order:Number(value)})}),createButton('Edit text','',async()=>{const title=prompt('Title:',item.title||'');if(title===null)return;const caption=prompt('Caption:',item.caption||'');if(caption===null)return;await updateGroup(group,{title,caption})}),createButton('Delete','danger',async()=>{if(confirm(isGallery?'Delete this entire book gallery and all its images?':'Delete this portfolio item and its uploaded file?'))await deleteGroup(group)}));card.append(actions);$('items').append(card);
 }
}
async function updateGroup(group,changes){const ids=group.map(x=>x.id);const {error}=await client.from('portfolio_items').update({...changes,updated_at:new Date().toISOString()}).in('id',ids);if(error)alert(error.message);else await loadItems()}
async function deleteGroup(group){const {error}=await client.from('portfolio_items').delete().in('id',group.map(x=>x.id));if(error)return alert(error.message);const imagePaths=group.map(x=>x.image_path).filter(Boolean),videoPaths=group.map(x=>x.video_path).filter(Boolean);await removeStorage(IMAGE_BUCKET,imagePaths);await removeStorage(VIDEO_BUCKET,videoPaths);await loadItems()}
$('refreshBtn').addEventListener('click',loadItems);start().catch(e=>message('loginMessage',e.message,true));
