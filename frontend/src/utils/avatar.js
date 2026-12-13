/**
 * Read an avatar image and shrink it before it becomes a data URL.
 * The backend stores a maximum of 200,000 characters, so sending a raw
 * photo would be cut off and corrupt the image.
 */
const MAX_DATA_URL_LENGTH = 120000;
const MAX_DIMENSION = 256;

export async function readAvatarFile(file) {
  if (!file) return null;
  if (!file.type?.startsWith('image/')) {
    throw new Error('Choose an image file (PNG, JPEG, GIF or WebP).');
  }

  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read the image.'));
    reader.readAsDataURL(file);
  });

  // An animated GIF cannot go through a canvas without losing the animation.
  if (file.type === 'image/gif' && dataUrl.length <= MAX_DATA_URL_LENGTH) return dataUrl;

  const image = await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not open the image.'));
    img.src = dataUrl;
  });

  const scale = Math.min(1, MAX_DIMENSION / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);

  const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  const resized = canvas.toDataURL(type, 0.85);
  if (resized.length > MAX_DATA_URL_LENGTH) {
    throw new Error('Image is too large. Choose a smaller picture.');
  }
  return resized;
}
