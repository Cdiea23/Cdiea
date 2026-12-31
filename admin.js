/* Add your Supabase project URL and anon/public key below.
   NEVER put the service_role key in this file. */
const SUPABASE_URL = 'https://iwsysjsfuacvkagunodg.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_Bh-hnU-t3i-ljGmTnyY__Q_6UcTG7uQ';
const BUCKET = 'portfolio-images';

const $ = (id) => document.getElementById(id);
let client = null;
let currentUser = null;

function setMessage(id, message, isError = false) {
  const node = $(id); node.textContent = message; node.style.color = isError ? '#ff8585' : '';
}
function configured() {
  return SUPABASE_URL.startsWith('https://') && !SUPABASE_URL.includes('PASTE_') && !SUPABASE_ANON_KEY.includes('PASTE_');
}
function showDashboard(user) {
  currentUser = user;
  $('loginPanel').classList.add('hidden'); $('dashboard').classList.remove('hidden'); $('logoutBtn').classList.remove('hidden');
  $('accountLabel').textContent = user.email || '';
  loadItems();
}
async function checkAdmin(user) {
  const { data, error } = await client.from('admin_users').select('id').eq('id', user.id).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('This account is not registered as an admin.');
}
async function start() {
  if (!configured()) { setMessage('loginMessage', 'Setup required: add your Supabase Project URL and anon public key in admin.js.', true); return; }
  client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const { data: { session } } = await client.auth.getSession();
  if (session?.user) { try { await checkAdmin(session.user); showDashboard(session.user); } catch (e) { await client.auth.signOut(); setMessage('loginMessage', e.message, true); } }
}
$('loginForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!configured()) return setMessage('loginMessage', 'Add your Supabase Project URL and anon public key in admin.js first.', true);
  client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  setMessage('loginMessage', 'Signing in…');
  const { data, error } = await client.auth.signInWithPassword({ email: $('email').value.trim(), password: $('password').value });
  if (error) return setMessage('loginMessage', error.message, true);
  try { await checkAdmin(data.user); setMessage('loginMessage', ''); showDashboard(data.user); }
  catch (e) { await client.auth.signOut(); setMessage('loginMessage', e.message, true); }
});
$('logoutBtn').addEventListener('click', async () => { await client.auth.signOut(); currentUser = null; $('dashboard').classList.add('hidden'); $('loginPanel').classList.remove('hidden'); $('logoutBtn').classList.add('hidden'); });

$('uploadForm').addEventListener('submit', async (event) => {
  event.preventDefault(); if (!client || !currentUser) return;
  const file = $('imageFile').files[0]; if (!file) return;
  if (!file.type.startsWith('image/')) return setMessage('uploadMessage', 'Please choose an image file.', true);
  if (file.size > 12 * 1024 * 1024) return setMessage('uploadMessage', 'Image must be 12 MB or smaller.', true);
  setMessage('uploadMessage', 'Uploading image…');
  const safeName = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
  const path = `${currentUser.id}/${Date.now()}-${safeName}`;
  const uploaded = await client.storage.from(BUCKET).upload(path, file, { upsert: false, contentType: file.type });
  if (uploaded.error) return setMessage('uploadMessage', uploaded.error.message, true);
  const record = { category: $('category').value, title: $('title').value.trim(), caption: $('caption').value.trim(), image_path: path, sort_order: Number($('sortOrder').value) || 0, alignment: $('alignment').value, display_size: $('displaySize').value, is_visible: $('visible').checked };
  const saved = await client.from('portfolio_items').insert(record);
  if (saved.error) { await client.storage.from(BUCKET).remove([path]); return setMessage('uploadMessage', saved.error.message, true); }
  $('uploadForm').reset(); $('visible').checked = true; $('displaySize').value = 'medium'; $('alignment').value = 'center';
  setMessage('uploadMessage', 'Uploaded successfully.'); loadItems();
});

async function loadItems() {
  $('items').innerHTML = '<p class="muted">Loading…</p>';
  const { data, error } = await client.from('portfolio_items').select('*').order('sort_order').order('created_at', { ascending: false });
  if (error) { $('items').textContent = error.message; return; }
  if (!data.length) { $('items').innerHTML = '<p class="muted">No portfolio items yet. Upload your first image above.</p>'; return; }
  $('items').innerHTML = '';
  for (const item of data) {
    const { data: signed, error: signError } = await client.storage.from(BUCKET).createSignedUrl(item.image_path, 3600);
    const card = document.createElement('article'); card.className = 'item';
    const img = document.createElement('img'); if (!signError) img.src = signed.signedUrl; img.alt = item.title || item.category;
    const info = document.createElement('div'); const heading = document.createElement('h3'); heading.textContent = item.title || item.category;
    const detail = document.createElement('p'); detail.textContent = `${item.category} · Order ${item.sort_order} · ${item.is_visible ? 'Visible' : 'Hidden'}${item.caption ? ' · ' + item.caption : ''}`;
    info.append(heading, detail);
    const actions = document.createElement('div'); actions.className = 'item-actions';
    const toggle = document.createElement('button'); toggle.className = 'button quiet'; toggle.textContent = item.is_visible ? 'Hide' : 'Show'; toggle.addEventListener('click', () => updateItem(item, { is_visible: !item.is_visible }));
    const order = document.createElement('button'); order.className = 'button quiet'; order.textContent = 'Change order'; order.addEventListener('click', async () => { const value = prompt('Enter display order number:', String(item.sort_order)); if (value !== null && Number.isFinite(Number(value))) await updateItem(item, { sort_order: Number(value) }); });
    const edit = document.createElement('button'); edit.className = 'button quiet'; edit.textContent = 'Edit text'; edit.addEventListener('click', async () => { const title = prompt('Title:', item.title || ''); if (title === null) return; const caption = prompt('Caption:', item.caption || ''); if (caption === null) return; await updateItem(item, { title, caption }); });
    const del = document.createElement('button'); del.className = 'button quiet danger'; del.textContent = 'Delete'; del.addEventListener('click', async () => { if (confirm('Delete this portfolio item and its image?')) await deleteItem(item); });
    actions.append(toggle, order, edit, del); card.append(img, info, actions); $('items').append(card);
  }
}
async function updateItem(item, changes) {
  const { error } = await client.from('portfolio_items').update({ ...changes, updated_at: new Date().toISOString() }).eq('id', item.id);
  if (error) alert(error.message); else loadItems();
}
async function deleteItem(item) {
  const removed = await client.from('portfolio_items').delete().eq('id', item.id);
  if (removed.error) return alert(removed.error.message);
  const storage = await client.storage.from(BUCKET).remove([item.image_path]);
  if (storage.error) alert('Item removed, but image cleanup failed: ' + storage.error.message);
  loadItems();
}
$('refreshBtn').addEventListener('click', loadItems);
start().catch((e) => setMessage('loginMessage', e.message, true));
