const { exportImages } = require('pdf-export-images');
const path = require('path');
const fs = require('fs');

async function extract() {
  const pdfPath = path.join(__dirname, 'HoD-Master-Catalog-1.pdf');
  const outDir = path.join(__dirname, 'assets', 'images', 'designs');
  
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  try {
    const images = await exportImages(pdfPath, outDir);
    console.log(`Extracted ${images.length} images.`);
    images.slice(0, 5).forEach(img => {
      console.log(img.name);
    });
  } catch (err) {
    console.error('Error extracting images:', err);
  }
}

extract();
