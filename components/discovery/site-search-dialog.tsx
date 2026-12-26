'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { CensorReveal } from '@/components/ui/censor-reveal';
import { searchDiscovery, type DiscoveryItem } from '@/lib/discovery';
import { RecentItems } from './recent-items';

export default function SearchDialog({
  open,
  setOpen,
  opener,
  items,
  loading,
  error,
  load,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  opener: React.RefObject<HTMLElement | null>;
  items: DiscoveryItem[];
  loading: boolean;
  error: boolean;
  load: () => void;
}) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const results = searchDiscovery(items, query, kind);
  const visible =
    query.trim() || kind
      ? results.slice(0, 40)
      : items.filter((item) => item.kind === 'Page');
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        className="max-h-[85dvh] w-[calc(100%-1.5rem)] max-w-2xl gap-3 overflow-hidden p-4 sm:p-6"
        aria-describedby={undefined}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (opener.current?.isConnected) opener.current.focus();
        }}
      >
        <DialogTitle>Search Scrapbook</DialogTitle>
        <input
          autoFocus
          type="search"
          aria-label="Search Scrapbook"
          placeholder="Find writing, concepts, projects…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="min-h-[44px] w-full rounded-md border border-input bg-background px-3 text-base"
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <label className="sr-only" htmlFor="site-search-kind">
            Collection
          </label>
          <select
            id="site-search-kind"
            value={kind}
            onChange={(event) => setKind(event.target.value)}
            className="min-h-[44px] max-w-full rounded-md border border-input bg-background px-2 text-sm"
          >
            <option value="">Everything</option>
            {['Workbench', 'Knowledge', 'Study', 'Project', 'Page'].map(
              (value) => (
                <option key={value}>{value}</option>
              )
            )}
          </select>
          <span role="status" className="text-xs text-muted-foreground">
            {loading
              ? 'Loading…'
              : error
                ? 'Search unavailable'
                : query.trim() || kind
                  ? `${results.length} ${results.length === 1 ? 'result' : 'results'}${results.length > 40 ? ' · first 40 shown' : ''}`
                  : ''}
          </span>
          {error && (
            <button className="min-h-[44px] text-sm underline" onClick={load}>
              Retry
            </button>
          )}
        </div>
        <div
          className="min-h-0 overflow-y-auto overscroll-contain"
          onClick={(event) => {
            if ((event.target as HTMLElement).closest('a')) setOpen(false);
          }}
        >
          {!query.trim() && !kind && <RecentItems items={items} />}
          <ul className="divide-y divide-border">
            {visible.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  prefetch={false}
                  className="block rounded-sm px-1 py-3 hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2"
                >
                  <span className="mb-1 block text-xs text-muted-foreground">
                    {item.kind}
                  </span>
                  <span className="block text-sm font-medium">
                    <CensorReveal text={item.title} />
                  </span>
                  {query.trim() && (
                    <span
                      className="mt-1 overflow-hidden text-xs leading-5 text-muted-foreground"
                      style={{
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                      }}
                    >
                      <CensorReveal text={item.summary} />
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
          {!loading && !error && visible.length === 0 && (
            <p className="py-5 text-sm text-muted-foreground">
              No matches. Try fewer words or another collection.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
