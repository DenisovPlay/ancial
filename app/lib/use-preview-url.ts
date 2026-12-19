import { useEffect, useMemo, useState, useRef } from 'react';
import { createObjectUrlPool } from './blob-url-cache.ts';

export function usePreviewUrls() {
  const [pool] = useState(createObjectUrlPool);
  useEffect(() => pool.clear, [pool]);
  return pool;
}

/** При замене файла запоздалый ответ загрузки не должен заменять новую обложку. */
export function usePreviewUrl() {
  const pool = usePreviewUrls();
  const active = useRef('');
  return useMemo(() => {
    function clear() {
      pool.clear();
      active.current = '';
    }
    return {
      clear,
      replace(file?: Blob) {
        clear();
        active.current = file ? pool.create(file) : '';
        return active.current;
      },
      finish(url: string) {
        if (!active.current || active.current !== url) return false;
        clear();
        return true;
      },
    };
  }, [pool]);
}
