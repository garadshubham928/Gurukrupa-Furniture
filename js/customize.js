/* ==========================================================================
   Gurukrupa Furniture — Customization Logic
   Handles URL parameters, dynamic rendering, and animations for designs.
   ========================================================================== */
(function() {
  'use strict';

  document.addEventListener('DOMContentLoaded', function() {
    initCustomizer();
  });

  function initCustomizer() {
    // 1. Get category from URL
    const urlParams = new URLSearchParams(window.location.search);
    const categoryId = urlParams.get('category') || 'sagwan'; // Default to sagwan if none provided

    // 2. Fetch data from catalog (defined in data.js)
    if (typeof productCatalog === 'undefined') {
      console.error("productCatalog is not defined. Make sure data.js is loaded.");
      return;
    }

    const categoryData = productCatalog[categoryId];
    
    if (!categoryData) {
      document.getElementById('customizer-title').textContent = "Category Not Found";
      document.getElementById('customizer-desc').textContent = "Sorry, we could not find the selected product category.";
      return;
    }

    // 3. Update Page Headers
    document.getElementById('customizer-title').textContent = "डिझाइन निवडा: " + categoryData.name;
    document.getElementById('customizer-desc').textContent = categoryData.description;

    // 4. Setup DOM Elements
    const baseImg = document.getElementById('preview-base-image');
    const previewImg = document.getElementById('preview-image');
    const previewName = document.getElementById('preview-design-name');
    const designsGrid = document.getElementById('designs-grid');
    const waAction = document.getElementById('action-whatsapp');

    if (baseImg) {
      baseImg.src = categoryData.baseImage;
    }

    // 5. Render Designs Grid
    designsGrid.innerHTML = '';
    categoryData.designs.forEach((design, index) => {
      const card = document.createElement('div');
      card.className = 'design-card';
      if (index === 0) card.classList.add('selected'); // First is selected by default
      card.dataset.id = design.id;

      card.innerHTML = `
        <div class="design-thumb-wrapper">
          <img src="${design.image}" alt="${design.name}" class="design-thumb" loading="lazy">
        </div>
        <div class="design-info">
          <h5>${design.name}</h5>
        </div>
      `;

      card.addEventListener('click', () => {
        // Remove selected class from all
        document.querySelectorAll('.design-card').forEach(c => c.classList.remove('selected'));
        // Add selected to clicked
        card.classList.add('selected');
        // Update Preview
        updatePreview(design);
      });

      designsGrid.appendChild(card);
    });

    // 6. Set Initial Preview (first item)
    if (categoryData.designs.length > 0) {
      updatePreview(categoryData.designs[0]);
    }

    // 7. Preview Update Function
    function updatePreview(design) {
      // Fade out current image
      previewImg.classList.add('fade-out');
      
      setTimeout(() => {
        previewImg.src = design.image;
        previewImg.style.objectPosition = 'center';
        previewImg.alt = design.name;
        previewName.textContent = design.name;

        // When image loads, fade it back in
        previewImg.onload = () => {
          previewImg.classList.remove('fade-out');
        };
        
        // Fallback if image is cached
        if (previewImg.complete) {
          previewImg.classList.remove('fade-out');
        }

        // Update WhatsApp Link
        const message = `नमस्कार, मला ${categoryData.name} मधील '${design.name}' या डिझाइनची चौकशी करायची आहे.`;
        waAction.href = `https://wa.me/919764486957?text=${encodeURIComponent(message)}`;

      }, 250); // Matches CSS transition duration
    }
  }

})();
