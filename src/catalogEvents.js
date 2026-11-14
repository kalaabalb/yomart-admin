const PUBLIC_RESOURCES = new Set(['categories', 'subCategories', 'brands', 'products', 'posters', 'stories', 'collections', 'store-settings', 'retailer-contacts', 'support-content']);

export function attachCatalogEvents({ api, onChange, EventSourceImpl = globalThis.EventSource, windowRef = globalThis.window, documentRef = globalThis.document }) {
  if (!api || !EventSourceImpl || !windowRef || !documentRef) return () => {};
  let source;
  let retryTimer;
  let failures = 0;
  let disposed = false;
  let lastEventId = '';
  const close = () => { source?.close(); source = undefined; if (retryTimer) windowRef.clearTimeout(retryTimer); retryTimer = undefined; };
  const open = () => {
    if (disposed || source || retryTimer || documentRef.visibilityState === 'hidden' || windowRef.navigator?.onLine === false) return;
    source = new EventSourceImpl(`${api.replace(/\/$/, '')}/events/catalog`);
    source.onopen = () => { failures = 0; };
    source.onerror = () => {
      source?.close(); source = undefined;
      failures += 1;
      const delay = Math.min(60_000, 2_000 * (2 ** Math.min(failures - 1, 5)));
      retryTimer = windowRef.setTimeout(() => { retryTimer = undefined; open(); }, delay);
    };
    source.addEventListener('catalog.resync', () => onChange());
    source.addEventListener('catalog.changed', (event) => {
      try {
        if (event.lastEventId && event.lastEventId === lastEventId) return;
        const changed = JSON.parse(event.data)?.resources;
        if (Array.isArray(changed) && changed.some((resource) => PUBLIC_RESOURCES.has(resource))) {
          lastEventId = event.lastEventId || '';
          onChange();
        }
      } catch { /* Ignore malformed invalidation data; normal API requests remain authoritative. */ }
    });
  };
  const visibility = () => documentRef.visibilityState === 'hidden' ? close() : open();
  const online = () => { onChange(); failures = 0; close(); open(); };
  documentRef.addEventListener('visibilitychange', visibility);
  windowRef.addEventListener('online', online);
  open();
  return () => {
    disposed = true;
    close();
    documentRef.removeEventListener('visibilitychange', visibility);
    windowRef.removeEventListener('online', online);
  };
}
