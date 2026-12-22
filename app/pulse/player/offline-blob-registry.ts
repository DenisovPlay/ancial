/**
 * Реестр активных Blob по их Object URL (blob:...).
 * На iOS Capacitor (capacitor://localhost) WKWebView может падать на fetch('blob:...'),
 * поэтому нативный мост забирает сам Blob напрямую из памяти без повторного fetch.
 */
const blobByObjectUrl = new Map<string, Blob>();

export function registerOfflineBlobUrl(objectUrl: string, blob: Blob) {
  blobByObjectUrl.set(objectUrl, blob);
}

export function getOfflineBlobByUrl(objectUrl: string): Blob | undefined {
  return blobByObjectUrl.get(objectUrl);
}

export function unregisterOfflineBlobUrl(objectUrl: string | null | undefined) {
  if (!objectUrl) return;
  blobByObjectUrl.delete(objectUrl);
}
