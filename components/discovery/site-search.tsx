'use client';

import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { usePathname } from 'next/navigation';
import { Search } from 'lucide-react';
import type { DiscoveryItem } from '@/lib/discovery';
import { loadDiscoveryIndex } from './recent-items';

const SearchDialog = lazy(() => import('./site-search-dialog'));

const OPEN_SEARCH_EVENT = 'scrapbook:open-search';
export function openSiteSearch() {
  window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));
}

export function SiteSearchTrigger() {
  return (
    <button
      type="button"
      aria-label="Search Scrapbook"
      title="Search Scrapbook (⌘/Ctrl K)"
      onClick={openSiteSearch}
      className="inline-flex h-12 w-11 items-center justify-center border-l border-border/50 hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2"
    >
      <Search className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}

export function SiteSearch() {
  const pathname = usePathname();
  const opener = useRef<HTMLElement | null>(null);
  const [open, setOpen] = useState<boolean | null>(null);
  const [items, setItems] = useState<DiscoveryItem[]>([]);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const load = useCallback(() => {
    setLoading(true);
    setError(false);
    void loadDiscoveryIndex()
      .then(setItems)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    const show = () => {
      opener.current = document.activeElement as HTMLElement | null;
      load();
      setOpen(true);
    };
    const keydown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== 'k'
      )
        return;
      // Space keeps its existing local command search; Shift opens the whole site.
      if (pathname.startsWith('/space') && !event.shiftKey) return;
      event.preventDefault();
      if (!open) {
        opener.current = document.activeElement as HTMLElement | null;
        load();
      }
      setOpen((value) => !value);
    };
    window.addEventListener(OPEN_SEARCH_EVENT, show);
    window.addEventListener('keydown', keydown);
    return () => {
      window.removeEventListener(OPEN_SEARCH_EVENT, show);
      window.removeEventListener('keydown', keydown);
    };
  }, [pathname, open, load]);
  if (open === null) return null;
  return (
    <Suspense
      fallback={
        <span role="status" className="sr-only">
          Loading search…
        </span>
      }
    >
      <SearchDialog
        open={open}
        setOpen={setOpen}
        opener={opener}
        items={items}
        loading={loading}
        error={error}
        load={load}
      />
    </Suspense>
  );
}
