/**
 * Единая утилита загрузки изображений через PHP V2 API (S3 / WebP).
 * Все вызовы загрузки аватарок, постов, треков, обложек и чатов используют этот эндпоинт.
 */

import { getStoredAuthToken } from './auth-fetch';
import { apiUrl } from './api-url';
import { IS_NATIVE_APP } from './platform';

export const UPLOAD_IMAGE_ENDPOINT = '/api/V2/upload/Image.php';

export interface UploadImageOptions {
  filename?: string;
  type?: 'avatar' | 'cover' | 'post' | 'chat' | 'comment' | 'track_cover' | 'album_cover' | 'playlist_cover' | 'other';
  targetType?: string;
  targetId?: string | number;
  isPrivate?: boolean;
}

export interface UploadImageResponse {
  success?: boolean;
  status?: string;
  url?: string;
  media_id?: number;
  data?: {
    url?: string;
    display_url?: string;
    media_id?: number;
    file_hash?: string;
    width?: number;
    height?: number;
    size?: number;
    mime?: string;
  };
  error?: string;
}

/**
 * Результат загрузки изображения.
 * Содержит публичный URL и числовой media_id для хранения в attachments сообщения.
 */
export interface UploadResult {
  url: string;
  media_id: number;
  display_url?: string;
  file_hash?: string;
  width?: number;
  height?: number;
}

export async function uploadImageDetailed(
  file: File | Blob,
  filenameOrOptions?: string | UploadImageOptions
): Promise<UploadResult> {
  const options: UploadImageOptions =
    typeof filenameOrOptions === 'string'
      ? { filename: filenameOrOptions }
      : (filenameOrOptions || {});

  const formData = new FormData();
  if (file instanceof File) {
    formData.append('image', file);
  } else {
    formData.append('image', file, options.filename || 'image.jpg');
  }

  if (options.type) {
    formData.append('type', options.type);
  }
  if (options.targetType) {
    formData.append('target_type', options.targetType);
  }
  if (options.targetId !== undefined && options.targetId !== null) {
    formData.append('target_id', String(options.targetId));
  }
  if (options.isPrivate !== undefined) {
    formData.append('is_private', options.isPrivate ? '1' : '0');
  }

  const token = getStoredAuthToken();
  const headers: Record<string, string> = {};
  let targetUrl = UPLOAD_IMAGE_ENDPOINT;

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
    // Приложение: только заголовок — токен в URL и теле не дублируем.
    if (!IS_NATIVE_APP) {
      formData.append('token', token);
      const separator = targetUrl.includes('?') ? '&' : '?';
      targetUrl = `${targetUrl}${separator}token=${encodeURIComponent(token)}`;
    }
  }

  const response = await fetch(apiUrl(targetUrl), {
    method: 'POST',
    body: formData,
    credentials: IS_NATIVE_APP ? 'omit' : 'include',
    headers,
  });

  if (!response.ok) {
    throw new Error(`Ошибка загрузки изображения (статус ${response.status})`);
  }

  const result = (await response.json()) as UploadImageResponse;
  const finalUrl = result.url || result.data?.url;
  const finalMediaId = result.media_id ?? result.data?.media_id ?? 0;

  if (!finalUrl || result.success === false) {
    throw new Error(result.error || 'Не удалось получить URL загруженного изображения');
  }

  return {
    url: finalUrl,
    media_id: finalMediaId,
    display_url: result.data?.display_url || finalUrl,
    file_hash: result.data?.file_hash,
    width: result.data?.width,
    height: result.data?.height,
  };
}

/**
 * Стандартная загрузка изображения (для обратной совместимости).
 * Возвращает только публичный URL.
 */
export async function uploadImage(
  file: File | Blob,
  filenameOrOptions?: string | UploadImageOptions
): Promise<string> {
  const result = await uploadImageDetailed(file, filenameOrOptions);
  return result.url;
}

export const DELETE_IMAGE_ENDPOINT = '/api/V2/upload/DeleteImage.php';

export interface DeleteImageOptions {
  media_id?: number;
  url?: string;
}

/**
 * Удаление загруженного изображения из S3 при отмене или очистке в UI.
 */
export async function deleteUploadedImage(options: DeleteImageOptions): Promise<boolean> {
  if (!options.media_id && !options.url) return false;

  const token = getStoredAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    const response = await fetch(apiUrl(DELETE_IMAGE_ENDPOINT), {
      method: 'POST',
      headers,
      credentials: IS_NATIVE_APP ? 'omit' : 'include',
      body: JSON.stringify({
        media_id: options.media_id || undefined,
        url: options.url || undefined,
        // Приложение: токен только в заголовке.
        token: IS_NATIVE_APP ? undefined : token || undefined,
      }),
    });

    if (!response.ok) return false;
    const result = (await response.json()) as { success?: boolean };
    return Boolean(result.success);
  } catch (err) {
    console.error('Failed to delete uploaded image:', err);
    return false;
  }
}

