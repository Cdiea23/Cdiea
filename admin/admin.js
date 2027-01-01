
/* CDIEA Admin Studio */

const SUPABASE_URL = 'https://iwsysjsfuacvkagunodg.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_Bh-hnU-t3i-ljGmTnyY__Q_6UcTG7uQ';

const IMAGE_BUCKET = 'portfolio-images';
const VIDEO_BUCKET = 'portfolio-videos';

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_VIDEO_BYTES = 500 * 1024 * 1024;

const MAX_DIMENSION = 5000;

const $ = id => document.getElementById(id);

let client = null;
let currentUser = null;
let editingGroup = null;
let editingItem = null;

const CATEGORY_KEY = 'cdiea-admin-last-category';

const labels = {
  'graphic-design': 'Graphic Designs',
  'banner': 'Banner Designs',
  'social-post': 'Social Posts',
  'thumbnail': 'Thumbnail Designs',
  'logo': 'Logo Designs',
  'book-cover': 'Book Cover Designs',
  'packaging': 'Packaging Designs',
  'edited-video': 'Edited Videos'
};


/* MESSAGES */

function message(id, text, isError = false) {
  const node = $(id);
  if (!node) return;

  node.textContent = text;
  node.style.color = isError ? '#ff8585' : '';
}

function safeName(name) {
  return name.toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'upload';
}

function configured() {
  return SUPABASE_URL.startsWith('https://') &&
    SUPABASE_ANON_KEY.length > 20 &&
    !SUPABASE_ANON_KEY.includes('PASTE_');
}


/* DIMENSION CONTROL */

function readDimension(id, label) {
  const raw = $(id).value.trim();

  if (!raw) return null;

  const value = Number(raw);

  if (
    !Number.isInteger(value) ||
    value < 1 ||
    value > MAX_DIMENSION
  ) {
    throw new Error(
      `${label} must be a whole number between 1 and ${MAX_DIMENSION} PX.`
    );
  }

  return value;
}

function getDimensions(widthId, heightId) {
  const width = readDimension(widthId, 'Width');
  const height = readDimension(heightId, 'Height');

  if ((width === null) !== (height === null)) {
    throw new Error('Please enter both Width and Height, or leave both empty.');
  }

  return {
    width_px: width,
    height_px: height
  };
}

function dimensionText(item) {
  if (item.width_px && item.height_px) {
    return `${item.width_px} × ${item.height_px} PX`;
  }

  return 'Default responsive size';
}


/* CATEGORY */

function savedCategory() {
  try {
    const value = localStorage.getItem(CATEGORY_KEY);
    return labels[value] ? value : 'social-post';
  } catch {
    return 'social-post';
  }
}

function rememberCategory(value) {
  try {
    localStorage.setItem(CATEGORY_KEY, value);
  } catch {}
}


/* AUTHENTICATION */

function showDashboard(user) {
  currentUser = user;

  $('loginPanel').classList.add('hidden');
  $('dashboard').classList.remove('hidden');
  $('logoutBtn').classList.remove('hidden');

  $('accountLabel').textContent = user.email || '';

  $('category').value = savedCategory();

  syncUploadFields();
  loadItems();
}

async function checkAdmin(user) {
  const { data, error } = await client
    .from('admin_users')
    .select('id')
    .eq('id', user.id)
    .maybeSingle();

  if (error) throw error;

  if (!data) {
    throw new Error('This account is not registered as an admin.');
  }
}

async function start() {
  if (!configured()) {
    message('loginMessage', 'Supabase setup is incomplete.', true);
    return;
  }

  client = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
  );

  const {
    data: { session },
    error
  } = await client.auth.getSession();

  if (error) throw error;

  if (session?.user) {
    try {
      await checkAdmin(session.user);
      showDashboard(session.user);
    } catch (error) {
      await client.auth.signOut();
      message('loginMessage', error.message, true);
    }
  }
}

$('loginForm').addEventListener('submit', async event => {
  event.preventDefault();

  if (!configured()) {
    return message(
      'loginMessage',
      'Supabase setup is incomplete.',
      true
    );
  }

  client = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
  );

  message('loginMessage', 'Signing in…');

  const { data, error } = await client.auth.signInWithPassword({
    email: $('email').value.trim(),
    password: $('password').value
  });

  if (error) {
    return message('loginMessage', error.message, true);
  }

  try {
    await checkAdmin(data.user);

    message('loginMessage', '');
    showDashboard(data.user);

  } catch (err) {
    await client.auth.signOut();
    message('loginMessage', err.message, true);
  }
});

$('logoutBtn').addEventListener('click', async () => {
  if (client) await client.auth.signOut();

  currentUser = null;

  $('dashboard').classList.add('hidden');
  $('loginPanel').classList.remove('hidden');
  $('logoutBtn').classList.add('hidden');
});


/* UPLOAD FIELDS */

function syncUploadFields(clearFiles = false) {
  const isVideo = $('category').value === 'edited-video';
  const isBook = $('category').value === 'book-cover';

  $('imageField').classList.toggle('hidden', isVideo);
  $('videoField').classList.toggle('hidden', !isVideo);

  $('imageFile').required = !isVideo;
  $('videoFile').required = isVideo;

  $('imageFile').multiple = isBook;

  $('imageHelp').textContent = isBook
    ? 'Select 1–4 images. The first selected image becomes the cover.'
    : 'Choose one image. Keep it within 12 MB.';

  if (clearFiles) {
    $('imageFile').value = '';
    $('videoFile').value = '';
  }
}

$('category').addEventListener('change', () => {
  rememberCategory($('category').value);
  syncUploadFields(true);
});


/* STORAGE */

async function uploadStorage(bucket, path, file) {
  const { error } = await client.storage.from(bucket).upload(
    path,
    file,
    {
      upsert: false,
      contentType: file.type,
      cacheControl: '3600'
    }
  );

  if (error) throw error;

  return path;
}

async function removeStorage(bucket, paths) {
  const clean = [...new Set(paths.filter(Boolean))];

  if (!clean.length) return;

  const { error } = await client.storage.from(bucket).remove(clean);

  if (error) {
    console.warn('Storage cleanup failed:', error.message);
  }
}


/* FILE VALIDATION */

function validateFiles(files, isVideo, isBook) {
  if (!files.length) {
    throw new Error(isVideo
      ? 'Choose an MP4 video first.'
      : 'Choose at least one image first.');
  }

  if (isBook && (files.length < 1 || files.length > 4)) {
    throw new Error('Book Cover projects need 1 to 4 images.');
  }

  if (!isBook && !isVideo && files.length > 1) {
    throw new Error('Choose only one image for this category.');
  }

  for (const file of files) {
    if (isVideo) {
      if (
        !file.name.toLowerCase().endsWith('.mp4') ||
        (file.type && file.type !== 'video/mp4')
      ) {
        throw new Error('Please choose an MP4 video file.');
      }

      if (file.size > MAX_VIDEO_BYTES) {
        throw new Error('Video must be 500 MB or smaller.');
      }

    } else {
      if (
        !file.type.startsWith('image/') ||
        file.size > MAX_IMAGE_BYTES
      ) {
        throw new Error(
          'Each image must be a valid image file of 12 MB or smaller.'
        );
      }
    }
  }
}


/* UPLOAD ITEM */

$('uploadForm').addEventListener('submit', async event => {
  event.preventDefault();

  if (!client || !currentUser) return;

  const category = $('category').value;
  const isVideo = category === 'edited-video';
  const isBook = category === 'book-cover';

  rememberCategory(category);

  const files = isVideo
    ? [$('videoFile').files[0]].filter(Boolean)
    : Array.from($('imageFile').files || []);

  let dimensions;

  try {
    validateFiles(files, isVideo, isBook);
    dimensions = getDimensions('widthPx', 'heightPx');

  } catch (error) {
    return message('uploadMessage', error.message, true);
  }

  const button = $('uploadButton');

  button.disabled = true;
  button.textContent = 'Uploading…';

  const uploaded = [];

  try {
    message(
      'uploadMessage',
      isVideo
        ? 'Uploading video…'
        : `Uploading ${files.length} image${files.length === 1 ? '' : 's'}…`
    );

    const galleryId = isBook ? crypto.randomUUID() : null;
    const base = `${currentUser.id}/${Date.now()}`;

    const records = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];

      const bucket = isVideo ? VIDEO_BUCKET : IMAGE_BUCKET;

      const path = `${base}-${i + 1}-${safeName(file.name)}`;

      await uploadStorage(bucket, path, file);

      uploaded.push({ bucket, path });

      records.push({
        category,
        title: $('title').value.trim(),
        caption: $('caption').value.trim(),

        image_path: isVideo ? null : path,
        video_path: isVideo ? path : null,

        sort_order: (Number($('sortOrder').value) || 0) + i,

        alignment: $('alignment').value,
        display_size: $('displaySize').value,

        width_px: dimensions.width_px,
        height_px: dimensions.height_px,

        is_visible: $('visible').checked,

        gallery_id: galleryId,
        gallery_cover: i === 0
      });
    }

    const { error } = await client
      .from('portfolio_items')
      .insert(records);

    if (error) throw error;

    $('uploadForm').reset();

    $('category').value = category;
    $('visible').checked = true;

    $('displaySize').value = 'medium';
    $('alignment').value = 'center';
    $('sortOrder').value = '0';

    $('widthPx').value = '';
    $('heightPx').value = '';

    rememberCategory(category);
    syncUploadFields(true);

    message(
      'uploadMessage',
      isVideo
        ? 'Video uploaded successfully.'
        : isBook
          ? `Book gallery uploaded successfully (${files.length} images).`
          : 'Image uploaded successfully.'
    );

    await loadItems();

  } catch (error) {
    await Promise.all([
      removeStorage(
        IMAGE_BUCKET,
        uploaded
          .filter(x => x.bucket === IMAGE_BUCKET)
          .map(x => x.path)
      ),

      removeStorage(
        VIDEO_BUCKET,
        uploaded
          .filter(x => x.bucket === VIDEO_BUCKET)
          .map(x => x.path)
      )
    ]);

    message(
      'uploadMessage',
      error.message || 'Upload failed.',
      true
    );

  } finally {
    button.disabled = false;
    button.textContent = 'Upload item';
  }
});


/* BUTTON CREATION */

function createButton(text, kind, handler) {
  const button = document.createElement('button');

  button.type = 'button';

  button.className = 'button quiet' +
    (kind === 'danger' ? ' danger' : '');

  button.textContent = text;

  button.addEventListener('click', handler);

  return button;
}

function signedPreviewUrl(item) {
  const bucket = item.video_path ? VIDEO_BUCKET : IMAGE_BUCKET;
  const path = item.video_path || item.image_path;

  return client.storage.from(bucket).createSignedUrl(path, 3600);
}


/* LOAD ITEMS */

async function loadItems() {
  if (!client) return;

  $('items').innerHTML = '<p class="muted">Loading…</p>';

  const { data, error } = await client
    .from('portfolio_items')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });

  if (error) {
    $('items').textContent = error.message;
    return;
  }

  if (!data?.length) {
    $('items').innerHTML =
      '<p class="muted">No portfolio items yet. Upload your first project above.</p>';

    return;
  }

  const groups = new Map();

  for (const item of data) {
    const key = item.gallery_id || `single-${item.id}`;

    if (!groups.has(key)) groups.set(key, []);

    groups.get(key).push(item);
  }

  $('items').innerHTML = '';

  for (const group of groups.values()) {
    group.sort((a, b) =>
      (a.gallery_cover === false ? 1 : 0) -
      (b.gallery_cover === false ? 1 : 0)
    );

    const item = group[0];

    const isVideo = !!item.video_path;
    const isGallery = !!item.gallery_id;

    const card = document.createElement('article');

    card.className = 'item';
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.title = 'Click to edit this item';

    const preview = document.createElement('div');
    preview.className = 'item-preview-wrap';

    const { data: urlData } = await signedPreviewUrl(item);

    if (urlData?.signedUrl) {
      if (isVideo) {
        const video = document.createElement('video');

        video.className = 'item-preview video';
        video.controls = true;
        video.preload = 'metadata';
        video.src = urlData.signedUrl;

        preview.append(video);

      } else {
        const img = document.createElement('img');

        img.className = 'item-preview';
        img.alt = item.title || item.category;
        img.src = urlData.signedUrl;

        preview.append(img);
      }
    }

    const info = document.createElement('div');
    info.className = 'item-info';

    const kind = document.createElement('span');

    kind.className = 'item-kind';
    kind.textContent = labels[item.category] || item.category;

    const heading = document.createElement('h3');
    heading.textContent = item.title || 'Untitled project';

    const detail = document.createElement('p');

    detail.textContent =
      `${isGallery ? `${group.length} gallery images · ` : ''}` +
      `Order ${item.sort_order} · ${item.display_size || 'medium'} · ` +
      `${dimensionText(item)} · ` +
      `${item.is_visible ? 'Visible' : 'Hidden'}` +
      `${item.caption ? ' · ' + item.caption : ''}`;

    info.append(kind, heading, detail);

    card.append(preview, info);

    const actions = document.createElement('div');

    actions.className = 'item-actions';

    actions.append(
      createButton(
        'Edit item',
        '',
        () => openEditor(item, group)
      ),

      createButton(
        item.is_visible ? 'Hide' : 'Show',
        '',
        () => updateGroup(group, {
          is_visible: !item.is_visible
        })
      ),

      createButton(
        'Change order',
        '',
        async () => {
          const value = prompt(
            'Enter display order number:',
            String(item.sort_order)
          );

          if (
            value !== null &&
            value.trim() !== '' &&
            Number.isFinite(Number(value))
          ) {
            await updateGroup(group, {
              sort_order: Number(value)
            });
          }
        }
      ),

      createButton(
        'Delete',
        'danger',
        async () => {
          if (confirm(isGallery
            ? 'Delete this entire book gallery and all its images?'
            : 'Delete this portfolio item and its uploaded file?')) {
            await deleteGroup(group);
          }
        }
      )
    );

    actions.addEventListener('click', event => {
      event.stopPropagation();
    });

    card.append(actions);

    card.addEventListener('click', () => {
      openEditor(item, group);
    });

    card.addEventListener('keydown', event => {
      if (event.target !== card) return;

      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openEditor(item, group);
      }
    });

    $('items').append(card);
  }
}


/* EDIT ITEM */

function openEditor(item, group) {
  editingItem = item;
  editingGroup = group;

  $('editCategory').value = item.category;
  $('editTitle').value = item.title || '';
  $('editCaption').value = item.caption || '';

  $('editSize').value = item.display_size || 'medium';
  $('editAlignment').value = item.alignment || 'center';

  $('editOrder').value = item.sort_order ?? 0;

  $('editWidthPx').value = item.width_px ?? '';
  $('editHeightPx').value = item.height_px ?? '';

  $('editVisible').checked = !!item.is_visible;

  $('editFile').value = '';

  $('editMessage').textContent = '';
  $('editPreview').innerHTML = '';

  const preview = document.createElement(
    item.video_path ? 'video' : 'img'
  );

  preview.className = 'edit-image-preview';

  if (item.video_path) {
    preview.controls = true;
    preview.preload = 'metadata';
  } else {
    preview.alt = item.title || 'Current image';
  }

  signedPreviewUrl(item).then(({ data }) => {
    if (data?.signedUrl) {
      preview.src = data.signedUrl;
    }
  });

  $('editPreview').append(preview);

  $('editModal').classList.remove('hidden');

  document.body.classList.add('modal-open');
}

function closeEditor() {
  $('editModal').classList.add('hidden');

  document.body.classList.remove('modal-open');

  editingItem = null;
  editingGroup = null;

  $('editForm').reset();
}

$('closeEdit').addEventListener('click', closeEditor);
$('cancelEdit').addEventListener('click', closeEditor);

$('editModal').addEventListener('click', event => {
  if (event.target === $('editModal')) {
    closeEditor();
  }
});

document.addEventListener('keydown', event => {
  if (
    event.key === 'Escape' &&
    !$('editModal').classList.contains('hidden')
  ) {
    closeEditor();
  }
});


/* SAVE EDIT */

$('editForm').addEventListener('submit', async event => {
  event.preventDefault();

  if (!editingItem || !editingGroup) return;

  const button = $('saveEdit');

  button.disabled = true;
  button.textContent = 'Saving…';

  const item = editingItem;
  const group = editingGroup;

  const category = $('editCategory').value;
  const isVideo = !!item.video_path;

  const file = $('editFile').files[0];

  let newUpload = null;

  try {
    const dimensions = getDimensions(
      'editWidthPx',
      'editHeightPx'
    );

    const changes = {
      category,

      title: $('editTitle').value.trim(),
      caption: $('editCaption').value.trim(),

      display_size: $('editSize').value,
      alignment: $('editAlignment').value,

      sort_order: Number($('editOrder').value) || 0,

      width_px: dimensions.width_px,
      height_px: dimensions.height_px,

      is_visible: $('editVisible').checked,

      updated_at: new Date().toISOString()
    };

    if (file) {
      if (isVideo) {
        if (
          !file.name.toLowerCase().endsWith('.mp4') ||
          (file.type && file.type !== 'video/mp4')
        ) {
          throw new Error('Please choose an MP4 video file.');
        }

        if (file.size > MAX_VIDEO_BYTES) {
          throw new Error('Video must be 500 MB or smaller.');
        }

      } else {
        if (
          !file.type.startsWith('image/') ||
          file.size > MAX_IMAGE_BYTES
        ) {
          throw new Error(
            'Image must be valid and 12 MB or smaller.'
          );
        }
      }

      const bucket = isVideo ? VIDEO_BUCKET : IMAGE_BUCKET;

      const path =
        `${currentUser.id}/${Date.now()}-${safeName(file.name)}`;

      await uploadStorage(bucket, path, file);

      newUpload = { bucket, path };
    }

    const { error } = await client
      .from('portfolio_items')
      .update(changes)
      .in('id', group.map(row => row.id));

    if (error) throw error;

    if (newUpload) {
      const pathChange = isVideo
        ? { video_path: newUpload.path }
        : { image_path: newUpload.path };

      const { error: fileUpdateError } = await client
        .from('portfolio_items')
        .update(pathChange)
        .eq('id', item.id);

      if (fileUpdateError) throw fileUpdateError;

      const oldPath = isVideo
        ? item.video_path
        : item.image_path;

      await removeStorage(
        isVideo ? VIDEO_BUCKET : IMAGE_BUCKET,
        [oldPath]
      );
    }

    await loadItems();

    closeEditor();

  } catch (error) {
    if (newUpload) {
      await removeStorage(
        newUpload.bucket,
        [newUpload.path]
      );
    }

    message(
      'editMessage',
      error.message || 'Could not save changes.',
      true
    );

  } finally {
    button.disabled = false;
    button.textContent = 'Save changes';
  }
});


/* UPDATE GROUP */

async function updateGroup(group, changes) {
  const ids = group.map(item => item.id);

  const { error } = await client
    .from('portfolio_items')
    .update({
      ...changes,
      updated_at: new Date().toISOString()
    })
    .in('id', ids);

  if (error) {
    alert(error.message);
  } else {
    await loadItems();
  }
}


/* DELETE GROUP */

async function deleteGroup(group) {
  const { error } = await client
    .from('portfolio_items')
    .delete()
    .in('id', group.map(item => item.id));

  if (error) {
    return alert(error.message);
  }

  const imagePaths = group
    .map(x => x.image_path)
    .filter(Boolean);

  const videoPaths = group
    .map(x => x.video_path)
    .filter(Boolean);

  await removeStorage(IMAGE_BUCKET, imagePaths);
  await removeStorage(VIDEO_BUCKET, videoPaths);

  await loadItems();
}


/* REFRESH */

$('refreshBtn').addEventListener('click', loadItems);


/* START */

start().catch(error => {
  message('loginMessage', error.message, true);
});
