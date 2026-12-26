export async function httpsGetJson<T>(url: string | URL): Promise<T> {
  const response = await fetch(url, {
    cache: 'no-store',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(4_000),
  });
  if (response.status >= 500) throw new Error(`Metadata API returned ${response.status}`);
  return response.json() as Promise<T>;
}
