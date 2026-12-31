import { supabase } from './supabase';
import { compressImage } from '@grani/ui';

export type MerchantImageKind = 'logo' | 'banner' | 'product';

const IMAGE_SETTINGS: Record<MerchantImageKind, { bucket: string; maxDimension: number }> = {
  logo: { bucket: 'merchant-assets', maxDimension: 512 },
  banner: { bucket: 'merchant-assets', maxDimension: 1200 },
  product: { bucket: 'menu-images', maxDimension: 800 },
};

export async function uploadMerchantImage(
  kind: MerchantImageKind,
  merchantId: string,
  file: File,
  productId?: string,
): Promise<string> {
  if (!merchantId) {
    throw new Error('No se encontró el comercio para subir la imagen.');
  }
  if (kind === 'product' && !productId) {
    throw new Error('Guarda el producto antes de subir su imagen.');
  }

  const settings = IMAGE_SETTINGS[kind];
  const blob = await compressImage(file, settings.maxDimension);
  const filePath =
    kind === 'product'
      ? `${merchantId}/${productId}.webp`
      : `${merchantId}/${kind}.webp`;

  const { error } = await supabase.storage.from(settings.bucket).upload(filePath, blob, {
    cacheControl: '3600',
    contentType: blob.type,
    upsert: true,
  });

  if (error) {
    throw new Error(`No se pudo subir la imagen: ${error.message}`);
  }

  const { data } = supabase.storage.from(settings.bucket).getPublicUrl(filePath);
  const cacheBuster = `t=${Date.now()}`;
  return `${data.publicUrl}${data.publicUrl.includes('?') ? '&' : '?'}${cacheBuster}`;
}
