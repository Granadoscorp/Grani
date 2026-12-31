const MAX_IMAGE_FILE_SIZE = 5 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function canvasToBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('No pudimos procesar esta imagen.'));
        }
      },
      type,
      0.82,
    );
  });
}

export async function compressImage(file: File, maxDimension: number): Promise<Blob> {
  if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Selecciona una imagen JPG, PNG o WebP.');
  }

  if (file.size > MAX_IMAGE_FILE_SIZE) {
    throw new Error('La imagen debe pesar máximo 5 MB antes de comprimir.');
  }
  if (!Number.isFinite(maxDimension) || maxDimension < 1) {
    throw new Error('El tamaño máximo de la imagen no es válido.');
  }

  const objectUrl = URL.createObjectURL(file);
  const image = new Image();
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('No pudimos leer la imagen seleccionada.'));
      image.src = objectUrl;
    });
  } catch {
    URL.revokeObjectURL(objectUrl);
    throw new Error('No pudimos leer la imagen seleccionada.');
  }

  try {
    const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));

    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('El navegador no pudo preparar la imagen.');
    }

    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const webp = await canvasToBlob(canvas, 'image/webp');
    if (webp.type === 'image/webp') return webp;

    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await canvasToBlob(canvas, 'image/jpeg');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
