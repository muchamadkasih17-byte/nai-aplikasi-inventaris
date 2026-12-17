export interface CompressedImageResult {
  dataUrl: string;
  originalSizeKB: number;
  compressedSizeKB: number;
}

function calcBase64SizeKB(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const base64Length = commaIdx >= 0 ? dataUrl.length - commaIdx - 1 : dataUrl.length;
  const approxBytes = Math.round((base64Length * 3) / 4);
  return Math.max(1, Math.round(approxBytes / 1024));
}

/**
 * Mengompres gambar di frontend sebelum dikirim ke Apps Script:
 * resize maksimal lebar 800px, kualitas JPEG 70%, maksimal 300KB.
 */
export async function compressImageFile(
  file: File,
  maxWidth = 800,
  quality = 0.7,
  maxSizeKB = 300
): Promise<CompressedImageResult> {
  const originalSizeKB = Math.round(file.size / 1024);

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file foto.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File bukan gambar yang valid.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser tidak mendukung kompresi foto.'));
          return;
        }

        const renderAt = (w: number, h: number, q: number) => {
          canvas.width = w;
          canvas.height = h;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const url = canvas.toDataURL('image/jpeg', q);
          return { url, sizeKB: calcBase64SizeKB(url) };
        };

        let currentWidth = width;
        let currentHeight = height;
        let currentQuality = quality;
        let result = renderAt(currentWidth, currentHeight, currentQuality);

        // Turunkan kualitas bertahap jika ukuran masih melebihi 300KB
        while (result.sizeKB > maxSizeKB && currentQuality > 0.35) {
          currentQuality = Math.max(0.35, Number((currentQuality - 0.1).toFixed(2)));
          result = renderAt(currentWidth, currentHeight, currentQuality);
        }

        // Jika masih di atas 300KB, kecilkan dimensi bertahap
        while (result.sizeKB > maxSizeKB && currentWidth > 320) {
          currentWidth = Math.round(currentWidth * 0.8);
          currentHeight = Math.round(currentHeight * 0.8);
          result = renderAt(currentWidth, currentHeight, currentQuality);
        }

        resolve({
          dataUrl: result.url,
          originalSizeKB,
          compressedSizeKB: result.sizeKB,
        });
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
