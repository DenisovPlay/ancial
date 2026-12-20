import { useCallback, useEffect, useRef, useState } from 'react';
import { usePreviewUrl } from '../../lib/use-preview-url';
import { uploadImage, type UploadImageOptions } from '../../lib/upload';

const isObjectUrl = (url: string) => /^blob:/i.test(url.trim());

/** A preview is never an upload result. null from forSubmit means the current choice is pending. */
export function useCoverUpload() {
  const preview = usePreviewUrl();
  const saved = useRef('');
  const pending = useRef(false);
  const [display, setDisplay] = useState({ url: '', uploading: false });

  useEffect(() => preview.clear, [preview]);

  const setUrl = useCallback((url: string) => {
    saved.current = isObjectUrl(url) ? '' : url;
    if (!pending.current) setDisplay({ url: saved.current, uploading: false });
  }, []);

  async function upload(file: File, options: UploadImageOptions, onError: () => void) {
    const objectUrl = preview.replace(file);
    pending.current = true;
    setDisplay({ url: objectUrl, uploading: true });

    let url = '';
    try {
      url = await uploadImage(file, options);
    } catch {
      // Keep the last successful cover and let the user retry the same file.
    }
    if (!preview.finish(objectUrl)) return;

    const uploaded = typeof url === 'string' && !!url.trim() && !isObjectUrl(url);
    if (uploaded) saved.current = url;
    pending.current = false;
    setDisplay({ url: saved.current, uploading: false });
    if (!uploaded) onError();
  }

  return {
    ...display,
    setUrl,
    upload,
    forSubmit: () => pending.current ? null : saved.current,
  };
}
