import crypto from 'crypto';
import { config } from '../config';

/**
 * CloudinaryService — Uploads base64/data-URI profile photos to Cloudinary using signed REST upload.
 * In development without Cloudinary keys, falls back to storing the validated data URI directly.
 */
export const CloudinaryService = {
  isConfigured(): boolean {
    return Boolean(
      config.cloudinaryCloudName &&
        config.cloudinaryApiKey &&
        config.cloudinaryApiSecret
    );
  },

  async uploadImage(
    imageDataUrl: string,
    folder: string,
    publicIdPrefix: string
  ): Promise<string> {
    if (!imageDataUrl.startsWith('data:image/')) {
      throw new Error('Invalid image format. Please upload a valid PNG, JPG, or WebP image.');
    }

    if (!this.isConfigured()) {
      if (config.env === 'production') {
        throw new Error(
          'Cloudinary is not configured. Please set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.'
        );
      }
      console.warn('⚠️ Cloudinary keys not configured — storing compressed data URL in dev mode.');
      return imageDataUrl;
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const publicId = `${publicIdPrefix}_${timestamp}`;

    // Cloudinary signature: parameters sorted alphabetically, joined with &, appended with api_secret
    const paramsToSign = `folder=${folder}&public_id=${publicId}&timestamp=${timestamp}${config.cloudinaryApiSecret}`;
    const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex');

    const formData = new FormData();
    formData.append('file', imageDataUrl);
    formData.append('api_key', config.cloudinaryApiKey!);
    formData.append('timestamp', String(timestamp));
    formData.append('folder', folder);
    formData.append('public_id', publicId);
    formData.append('signature', signature);

    const uploadUrl = `https://api.cloudinary.com/v1_1/${config.cloudinaryCloudName}/image/upload`;
    const response = await fetch(uploadUrl, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      console.error('Cloudinary upload failed:', response.status, errBody);
      throw new Error('Failed to upload image to Cloudinary.');
    }

    const data: any = await response.json();
    if (!data.secure_url) {
      throw new Error('Cloudinary did not return a secure image URL.');
    }

    return data.secure_url as string;
  },

  async uploadProfilePhoto(imageDataUrl: string, userId: string): Promise<string> {
    return this.uploadImage(imageDataUrl, 'ridenearby/avatars', `user_${userId}`);
  },
};
