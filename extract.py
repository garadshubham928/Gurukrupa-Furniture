import fitz  # PyMuPDF
import os

pdf_path = "HoD-Master-Catalog-1.pdf"
out_dir = os.path.join("assets", "images", "designs")

os.makedirs(out_dir, exist_ok=True)

doc = fitz.open(pdf_path)
extracted = 0

for i in range(len(doc)):
    page = doc[i]
    image_list = page.get_images(full=True)
    
    for img_index, img in enumerate(image_list):
        xref = img[0]
        base_image = doc.extract_image(xref)
        image_bytes = base_image["image"]
        image_ext = base_image["ext"]
        
        # Save image
        image_name = f"design_{extracted + 1}.{image_ext}"
        image_path = os.path.join(out_dir, image_name)
        
        with open(image_path, "wb") as f:
            f.write(image_bytes)
            
        print(f"Extracted: {image_name}")
        extracted += 1
        
        if extracted >= 5:
            break
            
    if extracted >= 5:
        break

print(f"Successfully extracted {extracted} designs.")
