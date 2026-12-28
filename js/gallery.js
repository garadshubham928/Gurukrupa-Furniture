document.addEventListener('DOMContentLoaded', () => {
  const galleryGrid = document.getElementById('dynamic-gallery');
  const filtersContainer = document.getElementById('gallery-filters') || document.querySelector('.gallery-filters');
  const emptyStateEl = document.getElementById('gallery-empty-state');

  const DEFAULT_CATEGORIES = [
    { id: 'doors', label: 'Doors' },
    { id: 'frames', label: 'Door Frames' },
    { id: 'temple', label: 'Temple Frames' }
  ];

  let categories = [...DEFAULT_CATEGORIES];
  let galleryData = [];
  let activeFilter = 'all';
  let isAdmin = false;

  // --- Helpers ---
  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function decodeBase64Utf8(base64) {
    const cleaned = base64.replace(/\s+/g, '');
    const binary = atob(cleaned);
    const bytes = Uint8Array.from(binary, ch => ch.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  }

  function encodeBase64Utf8(text) {
    const bytes = new TextEncoder().encode(text);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  function formatCSVField(value) {
    const str = String(value ?? '');
    if (/[",\r\n]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function parseCSVLine(line) {
    const result = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  }

  function parseCSV(text) {
    const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter(line => line.trim() !== '');
    if (lines.length < 2) return [];
    const headers = parseCSVLine(lines[0]);
    return lines.slice(1).map(line => {
      const values = parseCSVLine(line);
      const obj = {};
      headers.forEach((header, i) => {
        obj[header.trim()] = values[i] !== undefined ? values[i].trim() : '';
      });
      return obj;
    });
  }

  function buildCategoriesCSV(list) {
    const rows = ['id,label'];
    list.forEach(cat => {
      rows.push(`${formatCSVField(cat.id)},${formatCSVField(cat.label)}`);
    });
    return rows.join('\n') + '\n';
  }

  function generateCategoryId(label) {
    const slug = String(label || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32);

    const baseId = slug || ('cat_' + Date.now());
    let candidate = baseId;
    let suffix = 2;
    const existingIds = new Set(categories.map(c => c.id.toLowerCase()));
    while (existingIds.has(candidate.toLowerCase())) {
      candidate = `${baseId}-${suffix}`;
      suffix++;
    }
    return candidate;
  }

  function formatFallbackLabel(id) {
    return String(id || '')
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, ch => ch.toUpperCase());
  }

  function mergeCategories(...lists) {
    const map = new Map();
    lists.flat().forEach(item => {
      if (!item || !item.id) return;
      const cleanId = String(item.id).trim();
      const key = cleanId.toLowerCase();
      if (!key) return;
      if (!map.has(key)) {
        map.set(key, {
          id: cleanId,
          label: (item.label && String(item.label).trim()) || formatFallbackLabel(cleanId)
        });
      }
    });
    return Array.from(map.values());
  }

  function getStoredCategories() {
    try {
      const raw = JSON.parse(localStorage.getItem('added_gallery_categories') || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  function saveStoredCategories(list) {
    localStorage.setItem('added_gallery_categories', JSON.stringify(list));
  }

  // --- Categories Loading & Rendering ---
  async function loadCategories() {
    let remoteCategories = [];
    let remoteLoaded = false;

    try {
      const response = await fetch('../data/categories.csv');
      if (response.ok) {
        const csvText = await response.text();
        remoteCategories = parseCSV(csvText).filter(row => row.id && row.label);
        remoteLoaded = true;
      }
    } catch (err) {
      console.warn('Could not fetch categories.csv, using defaults:', err);
    }

    const storedCategories = getStoredCategories();

    // Clean up locally cached categories once they appear in remote categories.csv
    if (remoteLoaded && storedCategories.length) {
      const remoteIds = new Set(remoteCategories.map(c => c.id.toLowerCase()));
      const remainingLocal = storedCategories.filter(c => c && c.id && !remoteIds.has(c.id.toLowerCase()));
      if (remainingLocal.length !== storedCategories.length) {
        saveStoredCategories(remainingLocal);
      }
    }

    const fromGallery = galleryData
      .filter(item => item && item.category)
      .map(item => ({ id: item.category, label: formatFallbackLabel(item.category) }));

    categories = mergeCategories(DEFAULT_CATEGORIES, remoteCategories, storedCategories, fromGallery);
    renderCategoryFilters();
  }

  function renderCategoryFilters() {
    if (!filtersContainer) return;

    const validIds = new Set(['all', ...categories.map(c => c.id)]);
    if (!validIds.has(activeFilter)) {
      activeFilter = 'all';
    }

    let html = `<button type="button" class="filter-btn${activeFilter === 'all' ? ' active' : ''}" data-filter="all" data-filter-bound="true">सर्व (All)</button>`;
    categories.forEach(cat => {
      const isActive = activeFilter === cat.id;
      html += `<button type="button" class="filter-btn${isActive ? ' active' : ''}" data-filter="${escapeHtml(cat.id)}" data-filter-bound="true">${escapeHtml(cat.label)}</button>`;
    });

    filtersContainer.innerHTML = html;
    applyCategoryFilter(activeFilter);
  }

  function applyCategoryFilter(cat) {
    activeFilter = cat || 'all';
    if (filtersContainer) {
      filtersContainer.querySelectorAll('.filter-btn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-filter') === activeFilter);
      });
    }

    const currentItems = document.querySelectorAll('.gallery-item');
    let visibleCount = 0;
    currentItems.forEach(item => {
      const match = activeFilter === 'all' || item.getAttribute('data-category') === activeFilter;
      item.hidden = !match;
      if (match) visibleCount++;
    });

    if (emptyStateEl) {
      emptyStateEl.hidden = visibleCount > 0 || galleryData.length === 0;
    }
  }

  // Event delegation keeps filter buttons working reliably across dynamic re-renders
  if (filtersContainer) {
    filtersContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-btn');
      if (!btn || !filtersContainer.contains(btn)) return;
      applyCategoryFilter(btn.getAttribute('data-filter'));
    });
  }

  // Initialize Gallery
  async function initGallery() {
    try {
      const response = await fetch('../data/gallery.csv');
      if (!response.ok) throw new Error('Could not fetch gallery data');
      const csvText = await response.text();
      galleryData = parseCSV(csvText);

      // Load locally added items
      const addedItems = JSON.parse(localStorage.getItem('added_gallery_items') || '[]');
      galleryData = [...galleryData, ...addedItems];

      // Filter out locally deleted items
      const deletedItems = JSON.parse(localStorage.getItem('deleted_gallery_items') || '[]');
      galleryData = galleryData.filter(item => !deletedItems.includes(item.id));

      await loadCategories();
      renderGallery(galleryData);
    } catch (error) {
      console.error('Error loading gallery:', error);
      await loadCategories();
      galleryGrid.innerHTML = '<p style="text-align:center; width:100%;">Gallery images could not be loaded.</p>';
    }
  }

  // Render Gallery Items
  function renderGallery(items) {
    galleryGrid.innerHTML = '';

    // Sort by category
    items.sort((a, b) => (a.category || '').localeCompare(b.category || ''));

    items.forEach(item => {
      const div = document.createElement('div');
      div.className = 'gallery-item reveal';
      div.dataset.category = item.category;

      let html = `
        <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.caption)}" loading="lazy">
        <span class="cap">${escapeHtml(item.caption)}</span>
      `;

      if (isAdmin) {
        html += `<button class="admin-delete-btn" data-id="${escapeHtml(item.id)}">Delete</button>`;
      }

      div.innerHTML = html;
      galleryGrid.appendChild(div);
    });

    // Keep current filter applied after re-render
    applyCategoryFilter(activeFilter);

    // Re-bind script.js global logic
    if (typeof window.initScrollReveal === 'function') window.initScrollReveal();
    if (typeof window.initLightbox === 'function') window.initLightbox();

    bindAdminEvents();
  }

  // --- Admin Mode Logic ---
  const adminLoginBtn = document.getElementById('admin-login-btn');
  const adminBar = document.getElementById('admin-bar');
  const adminExitBtn = document.getElementById('admin-exit-btn');
  const adminAddBtn = document.getElementById('admin-add-btn');
  const adminAddCatBtn = document.getElementById('admin-add-cat-btn');

  let githubToken = '';
  let githubRepo = '';

  if (adminLoginBtn) {
    adminLoginBtn.addEventListener('click', () => {
      const repo = prompt('Enter your GitHub Repository (e.g. johndoe/gurukrupa-furniture):', localStorage.getItem('gh_repo') || '');
      if (!repo) return;

      const token = prompt('Enter your GitHub Personal Access Token (PAT):');
      if (!token) return;

      githubRepo = repo.trim();
      githubToken = token.trim();

      // Save repo for convenience, do NOT save token in localStorage for security
      localStorage.setItem('gh_repo', githubRepo);

      isAdmin = true;
      adminBar.style.display = 'flex';
      adminLoginBtn.style.display = 'none';
      document.body.classList.add('admin-active');
      renderGallery(galleryData);
      showToast('Admin Mode Enabled', 'success');
    });
  }

  if (adminExitBtn) {
    adminExitBtn.addEventListener('click', () => {
      isAdmin = false;
      githubToken = ''; // Clear token from memory
      adminBar.style.display = 'none';
      if (adminLoginBtn) adminLoginBtn.style.display = 'flex';
      document.body.classList.remove('admin-active');
      renderGallery(galleryData);
      showToast('Admin Mode Disabled', 'info');
    });
  }

  if (adminAddBtn) {
    adminAddBtn.addEventListener('click', () => {
      showAddModal();
    });
  }

  if (adminAddCatBtn) {
    adminAddCatBtn.addEventListener('click', () => {
      showAddCategoryModal();
    });
  }

  function populateCategorySelect(selectEl, selectedId) {
    if (!selectEl) return;
    selectEl.innerHTML = categories
      .map(cat => `<option value="${escapeHtml(cat.id)}">${escapeHtml(cat.label)}</option>`)
      .join('');
    if (selectedId && categories.some(c => c.id === selectedId)) {
      selectEl.value = selectedId;
    }
  }

  function showAddCategoryModal(options = {}) {
    const { stacked = false, onCreated = null } = options;
    const overlay = document.createElement('div');
    overlay.className = 'admin-modal-overlay' + (stacked ? ' is-stacked' : '');
    overlay.innerHTML = `
      <div class="admin-modal" role="dialog" aria-modal="true" aria-labelledby="add-cat-title">
        <h3 id="add-cat-title" style="margin-bottom: 8px; color:var(--charcoal);">Add New Category</h3>
        <p style="font-size: 13px; color: #666; margin-bottom: 20px;">Create a new gallery tab. Existing categories remain unchanged.</p>

        <div class="admin-modal-group">
          <label for="new-cat-name">Category Name:</label>
          <input type="text" id="new-cat-name" maxlength="50" placeholder="e.g. Windows, Pooja Mandirs, खिडकी" autocomplete="off">
          <div id="new-cat-slug" class="admin-field-hint">Filter ID: —</div>
          <div id="new-cat-error" class="admin-field-error" role="alert" hidden></div>
        </div>

        <div class="admin-modal-actions">
          <button type="button" id="btn-cancel-cat" class="btn btn-outline">Cancel</button>
          <button type="button" id="btn-save-cat" class="btn btn-primary">Add Category</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const nameInput = overlay.querySelector('#new-cat-name');
    const slugHint = overlay.querySelector('#new-cat-slug');
    const errorEl = overlay.querySelector('#new-cat-error');
    const saveBtn = overlay.querySelector('#btn-save-cat');
    const cancelBtn = overlay.querySelector('#btn-cancel-cat');

    const closeModal = () => {
      document.removeEventListener('keydown', onKeyDown);
      overlay.remove();
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeModal();
    };

    document.addEventListener('keydown', onKeyDown);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal();
    });

    nameInput.addEventListener('input', () => {
      const val = nameInput.value.trim();
      errorEl.hidden = true;
      if (!val) {
        slugHint.textContent = 'Filter ID: —';
      } else {
        const previewSlug = val.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
        slugHint.textContent = previewSlug ? `Filter ID: ${previewSlug}` : 'Filter ID: auto-generated';
      }
    });

    nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveBtn.click();
      }
    });

    cancelBtn.onclick = closeModal;

    saveBtn.onclick = async () => {
      const label = nameInput.value.trim();
      if (!label) {
        errorEl.textContent = 'Please enter a category name.';
        errorEl.hidden = false;
        nameInput.focus();
        return;
      }

      if (label.toLowerCase() === 'all' || label === 'सर्व (All)') {
        errorEl.textContent = 'This name is reserved for the All filter.';
        errorEl.hidden = false;
        return;
      }

      const duplicate = categories.some(c => c.label.trim().toLowerCase() === label.toLowerCase());
      if (duplicate) {
        errorEl.textContent = 'This category already exists.';
        errorEl.hidden = false;
        nameInput.focus();
        return;
      }

      const newCategory = {
        id: generateCategoryId(label),
        label: label
      };

      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';

      // 1. Add locally for instant feedback
      categories = mergeCategories(categories, [newCategory]);
      const stored = getStoredCategories();
      stored.push(newCategory);
      saveStoredCategories(stored);

      renderCategoryFilters();
      if (typeof onCreated === 'function') {
        onCreated(newCategory);
      }

      closeModal();
      showToast(`Saving "${newCategory.label}" to GitHub...`, 'info');

      // 2. Sync to GitHub categories.csv
      if (githubToken && githubRepo) {
        try {
          await uploadCategoryToGitHub(newCategory);
          showToast(`Category "${newCategory.label}" added!`, 'success');
        } catch (err) {
          console.error(err);
          alert('Category added locally, but failed to sync to GitHub! Check console for details and ensure your token has Contents read/write access.');
        }
      } else {
        alert('Missing GitHub credentials. Category saved locally only.');
      }
    };

    setTimeout(() => nameInput.focus(), 50);
  }

  function showAddModal() {
    const overlay = document.createElement('div');
    overlay.className = 'admin-modal-overlay';
    overlay.innerHTML = `
      <div class="admin-modal" role="dialog" aria-modal="true" aria-labelledby="add-img-title">
        <h3 id="add-img-title" style="margin-bottom: 12px; color:var(--charcoal);">Add New Image</h3>
        <p style="font-size: 13px; color: #666; margin-bottom: 20px;">Images are cropped to a perfect 4:5 ratio for the gallery.</p>

        <div class="admin-modal-group">
          <div class="admin-label-row">
            <label for="new-img-cat">Category:</label>
            <button type="button" id="btn-inline-add-cat" class="admin-link-btn">+ New Category</button>
          </div>
          <select id="new-img-cat"></select>
        </div>

        <div class="admin-modal-group">
          <label for="new-img-caption">Caption:</label>
          <input type="text" id="new-img-caption" placeholder="Enter image caption">
        </div>

        <div class="admin-modal-actions" style="flex-direction: column; gap: 10px; margin-top:20px;">
          <!-- Hidden inputs -->
          <input type="file" id="file-upload" accept="image/*" style="display:none;">
          <input type="file" id="camera-upload" accept="image/*" capture="environment" style="display:none;">

          <button type="button" id="btn-camera" class="btn btn-primary" style="width:100%; justify-content:center;">📷 Take Photo</button>
          <button type="button" id="btn-file" class="btn btn-outline" style="width:100%; justify-content:center; color:var(--charcoal); border-color:var(--stone);">📁 Choose from Gallery</button>
          <button type="button" id="btn-cancel-add" class="btn btn-outline" style="width:100%; justify-content:center; border:none; margin-top:10px;">Cancel</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const catSelect = overlay.querySelector('#new-img-cat');
    const preselect = activeFilter !== 'all' ? activeFilter : (categories[0] ? categories[0].id : '');
    populateCategorySelect(catSelect, preselect);

    const fileInput = overlay.querySelector('#file-upload');
    const cameraInput = overlay.querySelector('#camera-upload');

    overlay.querySelector('#btn-inline-add-cat').onclick = () => {
      showAddCategoryModal({
        stacked: true,
        onCreated: (newCategory) => {
          populateCategorySelect(catSelect, newCategory.id);
        }
      });
    };

    overlay.querySelector('#btn-cancel-add').onclick = () => overlay.remove();
    overlay.querySelector('#btn-camera').onclick = () => cameraInput.click();
    overlay.querySelector('#btn-file').onclick = () => fileInput.click();

    function handleFile(e) {
      const file = e.target.files[0];
      if (!file) return;
      const category = catSelect.value;
      const caption = overlay.querySelector('#new-img-caption').value;

      const reader = new FileReader();
      reader.onload = function(evt) {
        openCropper(evt.target.result, category, caption, overlay);
      };
      reader.readAsDataURL(file);
    }

    fileInput.addEventListener('change', handleFile);
    cameraInput.addEventListener('change', handleFile);
  }

  // --- Vanilla JS Image Cropper ---
  function openCropper(imageSrc, category, caption, parentOverlay) {
    const cropperOverlay = document.createElement('div');
    cropperOverlay.className = 'cropper-overlay';
    cropperOverlay.innerHTML = `
      <div class="cropper-container">
        <h3>Crop Image</h3>
        <p>Drag to move. Use slider to zoom.</p>
        <div class="canvas-wrap">
          <canvas id="crop-canvas" width="320" height="400"></canvas>
        </div>
        <div class="cropper-controls">
          <label>Zoom:</label>
          <input type="range" id="crop-zoom" min="0.1" max="3" step="0.01" value="1">
        </div>
        <div class="cropper-actions">
          <button id="crop-retake" class="btn btn-outline">Retake</button>
          <button id="crop-cancel" class="btn btn-outline">Cancel</button>
          <button id="crop-save" class="btn btn-primary">Crop & Save</button>
        </div>
      </div>
    `;
    document.body.appendChild(cropperOverlay);

    const canvas = document.getElementById('crop-canvas');
    const ctx = canvas.getContext('2d');
    const zoomSlider = document.getElementById('crop-zoom');

    let img = new Image();
    let scale = 1;
    let panX = 0;
    let panY = 0;
    let isDragging = false;
    let startX, startY;

    img.onload = () => {
      // Calculate initial scale to cover the 320x400 canvas (4:5 ratio)
      const scaleX = canvas.width / img.width;
      const scaleY = canvas.height / img.height;
      scale = Math.max(scaleX, scaleY);
      zoomSlider.min = scale * 0.5;
      zoomSlider.max = scale * 3;
      zoomSlider.value = scale;

      // Center it
      panX = (canvas.width - (img.width * scale)) / 2;
      panY = (canvas.height - (img.height * scale)) / 2;

      draw();
    };
    img.src = imageSrc;

    function draw() {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, panX, panY, img.width * scale, img.height * scale);
    }

    // Zoom
    zoomSlider.addEventListener('input', (e) => {
      const newScale = parseFloat(e.target.value);
      // Adjust pan to roughly zoom into center
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;
      panX = centerX - ((centerX - panX) * (newScale / scale));
      panY = centerY - ((centerY - panY) * (newScale / scale));
      scale = newScale;
      draw();
    });

    // Dragging (Mouse & Touch)
    function down(x, y) { isDragging = true; startX = x - panX; startY = y - panY; }
    function move(x, y) { if (isDragging) { panX = x - startX; panY = y - startY; draw(); } }
    function up() { isDragging = false; }

    canvas.addEventListener('mousedown', e => down(e.clientX, e.clientY));
    window.addEventListener('mousemove', e => move(e.clientX, e.clientY));
    window.addEventListener('mouseup', up);

    canvas.addEventListener('touchstart', e => { e.preventDefault(); down(e.touches[0].clientX, e.touches[0].clientY); }, {passive: false});
    window.addEventListener('touchmove', e => { if (isDragging) move(e.touches[0].clientX, e.touches[0].clientY); }, {passive: false});
    window.addEventListener('touchend', up);

    // Actions
    document.getElementById('crop-retake').onclick = () => {
      cropperOverlay.remove();
      // keep parent overlay open
    };
    document.getElementById('crop-cancel').onclick = () => {
      cropperOverlay.remove();
      parentOverlay.remove();
    };
    document.getElementById('crop-save').onclick = async () => {
      const croppedDataUrl = canvas.toDataURL('image/jpeg', 0.85);
      const timestamp = Date.now();
      const newId = 'img_' + timestamp;
      const fileName = `custom_design_${timestamp}.jpg`;

      const newItem = {
        id: newId,
        category: category,
        image: `../assets/images/designs/${fileName}`,
        caption: caption || 'New Design'
      };

      // 1. Instantly show it locally via localStorage for instant feedback
      let added = JSON.parse(localStorage.getItem('added_gallery_items') || '[]');
      // Temporarily store full data URL so preview works locally before github rebuilds
      added.push({...newItem, image: croppedDataUrl});
      localStorage.setItem('added_gallery_items', JSON.stringify(added));

      galleryData.push({...newItem, image: croppedDataUrl});
      renderGallery(galleryData);

      cropperOverlay.remove();
      parentOverlay.remove();
      showToast('Uploading to GitHub...', 'info');

      // 2. Upload to GitHub API
      if (githubToken && githubRepo) {
        try {
          const base64Content = croppedDataUrl.split(',')[1];
          await uploadToGitHub(fileName, base64Content, newItem);
        } catch (err) {
          console.error(err);
          alert('Failed to upload to GitHub! Check console for errors. Please ensure your token is valid.');
        }
      } else {
        alert('Missing GitHub credentials. Image saved locally only.');
      }
    };
  }

  // --- GitHub API Integration ---
  async function uploadCategoryToGitHub(newCategory) {
    const headers = {
      'Authorization': `Bearer ${githubToken}`,
      'Accept': 'application/vnd.github.v3+json',
      'Content-Type': 'application/json'
    };

    const catPath = 'data/categories.csv';
    const url = `https://api.github.com/repos/${githubRepo}/contents/${catPath}`;

    let existingSha = null;
    let baseList = [...DEFAULT_CATEGORIES];

    const getRes = await fetch(url, { headers });
    if (getRes.ok) {
      const fileData = await getRes.json();
      existingSha = fileData.sha;
      const remoteCsv = decodeBase64Utf8(fileData.content);
      baseList = parseCSV(remoteCsv).filter(row => row.id && row.label);
    } else if (getRes.status !== 404) {
      throw new Error(`Failed to fetch categories.csv (${getRes.status})`);
    }

    const updatedList = mergeCategories(DEFAULT_CATEGORIES, baseList, [newCategory]);
    const newCsvContent = buildCategoriesCSV(updatedList);
    const payload = {
      message: `Add gallery category: ${newCategory.label}`,
      content: encodeBase64Utf8(newCsvContent)
    };
    if (existingSha) {
      payload.sha = existingSha;
    }

    const putRes = await fetch(url, {
      method: 'PUT',
      headers: headers,
      body: JSON.stringify(payload)
    });
    if (!putRes.ok) {
      throw new Error(`Category upload failed (${putRes.status})`);
    }

    alert(`Category "${newCategory.label}" saved to GitHub! It will take about 1-2 minutes for your live website to update.`);
  }

  async function uploadToGitHub(fileName, base64Image, newItem) {
    const headers = {
      'Authorization': `Bearer ${githubToken}`,
      'Accept': 'application/vnd.github.v3+json',
      'Content-Type': 'application/json'
    };

    // Step 1: Upload Image
    const imagePath = `assets/images/designs/${fileName}`;
    const imageRes = await fetch(`https://api.github.com/repos/${githubRepo}/contents/${imagePath}`, {
      method: 'PUT',
      headers: headers,
      body: JSON.stringify({
        message: `Add gallery image: ${fileName}`,
        content: base64Image
      })
    });
    if (!imageRes.ok) throw new Error('Image upload failed');

    // Step 2: Get current gallery.csv
    const csvPath = `data/gallery.csv`;
    const csvGetRes = await fetch(`https://api.github.com/repos/${githubRepo}/contents/${csvPath}`, { headers });
    if (!csvGetRes.ok) throw new Error('Failed to fetch current CSV');

    const csvData = await csvGetRes.json();
    const currentCsvContent = decodeBase64Utf8(csvData.content).replace(/\s+$/, '');

    // Step 3: Append new row and upload CSV
    const newRow = `\n${formatCSVField(newItem.id)},${formatCSVField(newItem.category)},${formatCSVField(newItem.image)},${formatCSVField(newItem.caption)}`;
    const newCsvContent = currentCsvContent + newRow;
    const base64Csv = encodeBase64Utf8(newCsvContent);

    const csvPutRes = await fetch(`https://api.github.com/repos/${githubRepo}/contents/${csvPath}`, {
      method: 'PUT',
      headers: headers,
      body: JSON.stringify({
        message: `Update gallery.csv with ${fileName}`,
        content: base64Csv,
        sha: csvData.sha // Required to update an existing file
      })
    });
    if (!csvPutRes.ok) throw new Error('CSV update failed');

    alert('Successfully uploaded to GitHub! It will take about 1-2 minutes for your live website to update.');
  }

  function bindAdminEvents() {
    const deleteBtns = document.querySelectorAll('.admin-delete-btn');
    deleteBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation(); // prevent lightbox
        const id = e.target.getAttribute('data-id');
        if (confirm('Delete this image from the gallery?')) {
          // Hide locally
          let deleted = JSON.parse(localStorage.getItem('deleted_gallery_items') || '[]');
          deleted.push(id);
          localStorage.setItem('deleted_gallery_items', JSON.stringify(deleted));

          // Re-render
          galleryData = galleryData.filter(item => item.id !== id);
          renderGallery(galleryData);

          alert('Image hidden locally.\n\nTo delete PERMANENTLY for all users, you must open "data/gallery.csv" and remove this row, then push to GitHub.');
        }
      });
    });
  }

  // Simple Toast functionality
  function showToast(msg, type) {
    const toast = document.createElement('div');
    toast.className = `admin-toast ${type}`;
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  // Boot
  initGallery();
});
