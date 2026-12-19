/** Réduit une photo (JPEG) pour l'enregistrer dans le compte. maxChars = taille max du texte base64. */
export function resizePhoto(file, { max = 900, maxChars = 390000 } = {}) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const r = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      let q = 0.8, data = c.toDataURL('image/jpeg', q);
      while (data.length > maxChars && q > 0.35) { q -= 0.1; data = c.toDataURL('image/jpeg', q); }
      URL.revokeObjectURL(img.src);
      if (data.length > maxChars) { reject(new Error('Photo trop lourde, essayez-en une autre')); return; }
      resolve(data);
    };
    img.onerror = () => reject(new Error('Image illisible'));
    img.src = URL.createObjectURL(file);
  });
}
