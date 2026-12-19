/** Храним только URL, созданные владельцем. Повторное освобождение безопасно. */
export function createObjectUrlPool() {
  const urls = new Set<string>();
  function release(url: string) {
    if (urls.delete(url)) URL.revokeObjectURL(url);
  }
  return {
    create(blob: Blob) {
      const url = URL.createObjectURL(blob);
      urls.add(url);
      return url;
    },
    release,
    clear: () => urls.forEach(release),
    retainOnly(live: ReadonlySet<string>) {
      for (const url of urls) if (!live.has(url)) release(url);
    },
  };
}

/** Only unmounted images can be evicted. Blob.size counts encoded bytes, not decoded pixels. */
export function createBlobUrlCache(limit: number, byteLimit: number) {
  const pool = createObjectUrlPool();
  const entries = new Map<string, { url: string; bytes: number }>();
  const users = new Map<string, number>();
  let total = 0;

  function trim(force = false) {
    for (const [key, entry] of entries) {
      if (!force && entries.size <= limit && total <= byteLimit) break;
      if (users.has(key)) continue;
      entries.delete(key);
      total -= entry.bytes;
      pool.release(entry.url);
    }
  }

  return {
    get: (key: string) => entries.get(key)?.url,
    clearUnused: () => trim(true),
    retain(key: string) {
      users.set(key, (users.get(key) ?? 0) + 1);
      const entry = entries.get(key);
      if (entry) {
        entries.delete(key);
        entries.set(key, entry);
      }
      return () => {
        const remaining = (users.get(key) ?? 1) - 1;
        if (remaining > 0) users.set(key, remaining);
        else users.delete(key);
        trim();
      };
    },
    put(key: string, blob: Blob) {
      const current = entries.get(key);
      if (current) return current.url;
      const url = pool.create(blob);
      entries.set(key, { url, bytes: blob.size });
      total += blob.size;
      trim();
      return url;
    },
  };
}
