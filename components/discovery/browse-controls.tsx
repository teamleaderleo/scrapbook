'use client';

import { useSyncExternalStore } from 'react';

const FILTER_CHANGE = 'scrapbook:filters';
function subscribe(listener: () => void) {
  window.addEventListener('popstate', listener);
  window.addEventListener(FILTER_CHANGE, listener);
  return () => {
    window.removeEventListener('popstate', listener);
    window.removeEventListener(FILTER_CHANGE, listener);
  };
}

function replace(url: URL) {
  window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  window.dispatchEvent(new Event(FILTER_CHANGE));
}

export function useBrowseQuery() {
  // Render the complete list at build time. Restore URL filters on the client.
  const search = useSyncExternalStore(subscribe, () => location.search, () => '');
  const params = new URLSearchParams(search);
  function update(key: string, value: string) {
    const url = new URL(window.location.href);
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
    replace(url);
  }
  function clear() {
    const url = new URL(window.location.href);
    ['q', 'topic', 'kind'].forEach(key => url.searchParams.delete(key));
    replace(url);
  }
  return {
    query: params.get('q') ?? '',
    topic: params.get('topic') ?? '',
    kind: params.get('kind') ?? '',
    update,
    clear,
  };
}

export const controlClass =
  'min-h-[44px] min-w-0 rounded-md border border-input bg-background px-3 text-sm';
