document.addEventListener('DOMContentLoaded', () => {
  const galleryGrid = document.getElementById('dynamic-gallery');
  const filterBtns = document.querySelectorAll('.filter-btn');
  let galleryData = [];
  let isAdmin = false;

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

      renderGallery(galleryData);
    } catch (error) {
      console.error('Error loading gallery:', error);
      galleryGrid.innerHTML = '<p style="text-align:center; width:100%;">Gallery images could not be loaded.</p>';
    }
  }

  // Parse CSV
  function parseCSV(text) {
    const lines = text.split('\n').filter(line => line.trim() !== '');
    const headers = lines[0].split(',');
    return lines.slice(1).map(line => {
      const values = line.split(',');
      const obj = {};
      headers.forEach((header, i) => {
        obj[header.trim()] = values[i] ? values[i].trim() : '';
      });
      return obj;
    });
  }

  // Render Gallery Items
  function renderGallery(items) {
    galleryGrid.innerHTML = '';
    
    // Group by category if we want to show category headers, but for now we just render them
    // The user asked to "show the all images category wise". 
    // Wait, the filter buttons already exist. We will just render them in order of category.
    
    // Sort by category
    items.sort((a, b) => a.category.localeCompare(b.category));

    items.forEach(item => {
      const div = document.createElement('div');
      div.className = 'gallery-item reveal';
      div.dataset.category = item.category;
      
      let html = `
        <img src="${item.image}" alt="${item.caption}" loading="lazy">
        <span class="cap">${item.caption}</span>
      `;
      
      if (isAdmin) {
        html += `<button class="admin-delete-btn" data-id="${item.id}">Delete</button>`;
      }
      
      div.innerHTML = html;
      galleryGrid.appendChild(div);
    });

    // Re-bind script.js global logic
    if (typeof window.initScrollReveal === 'function') window.initScrollReveal();
    if (typeof window.initLightbox === 'function') window.initLightbox();
    if (typeof window.initGalleryFilter === 'function') window.initGalleryFilter();
    
    bindAdminEvents();
  }

  // --- Admin Mode Logic ---
  const adminLoginBtn = document.getElementById('admin-login-btn');
  const adminBar = document.getElementById('admin-bar');
  const adminExitBtn = document.getElementById('admin-exit-btn');
  const adminAddBtn = document.getElementById('admin-add-btn');

  let githubToken = '';
  let githubRepo = '';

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
    renderGallery(galleryData);
    showToast('Admin Mode Enabled', 'success');
  });

  adminExitBtn.addEventListener('click', () => {
    isAdmin = false;
    githubToken = ''; // Clear token from memory
    adminBar.style.display = 'none';
    adminLoginBtn.style.display = 'flex';
    renderGallery(galleryData);
    showToast('Admin Mode Disabled', 'info');
  });

  adminAddBtn.addEventListener('click', () => {
    showAddModal();
  });

  function showAddModal() {
    const overlay = document.createElement('div');
    overlay.className = 'admin-modal-overlay';
    overlay.innerHTML = `
      <div class="admin-modal">
        <h3 style="margin-bottom: 12px; color:var(--charcoal);">Add New Image</h3>
        <p style="font-size: 13px; color: #666; margin-bottom: 20px;">Images are cropped to a perfect 4:5 ratio for the gallery.</p>
        
        <div class="admin-modal-group">
          <label>Category:</label>
          <select id="new-img-cat">
            <option value="doors">Doors</option>
            <option value="frames">Door Frames</option>
            <option value="temple">Temple Frames</option>
          </select>
        </div>
        
        <div class="admin-modal-group">
          <label>Caption:</label>
          <input type="text" id="new-img-caption" placeholder="Enter image caption">
        </div>
        
        <div class="admin-modal-actions" style="flex-direction: column; gap: 10px; margin-top:20px;">
          <!-- Hidden inputs -->
          <input type="file" id="file-upload" accept="image/*" style="display:none;">
          <input type="file" id="camera-upload" accept="image/*" capture="environment" style="display:none;">
          
          <button id="btn-camera" class="btn btn-primary" style="width:100%; justify-content:center;">📷 Take Photo</button>
          <button id="btn-file" class="btn btn-outline" style="width:100%; justify-content:center; color:var(--charcoal); border-color:var(--stone);">📁 Choose from Gallery</button>
          <button id="btn-cancel-add" class="btn btn-outline" style="width:100%; justify-content:center; border:none; margin-top:10px;">Cancel</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const fileInput = document.getElementById('file-upload');
    const cameraInput = document.getElementById('camera-upload');

    document.getElementById('btn-cancel-add').onclick = () => overlay.remove();
    document.getElementById('btn-camera').onclick = () => cameraInput.click();
    document.getElementById('btn-file').onclick = () => fileInput.click();

    function handleFile(e) {
      const file = e.target.files[0];
      if (!file) return;
      const category = document.getElementById('new-img-cat').value;
      const caption = document.getElementById('new-img-caption').value;
      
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
    const currentCsvContent = atob(csvData.content.replace(/\\n/g, ''));
    
    // Step 3: Append new row and upload CSV
    const newRow = `\n${newItem.id},${newItem.category},${newItem.image},${newItem.caption}`;
    const newCsvContent = currentCsvContent + newRow;
    // Base64 encode the new string (handling utf-8 safely if needed, but standard btoa is ok for simple english chars)
    const base64Csv = btoa(unescape(encodeURIComponent(newCsvContent)));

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
