'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { Compass, X } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';

const loadGroups = () => import('./site-atlas-groups');
const AtlasGroups = lazy(() => loadGroups().then(module => ({ default: module.AtlasGroups })));
const Toaster = lazy(() => loadGroups().then(module => ({ default: module.Toaster })));

function warmAtlas() {
  void loadGroups().catch(() => {});
}

const triggerBase =
  'inline-flex h-11 min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-border/70 bg-card px-3 text-xs font-semibold text-foreground shadow-[0_3px_10px_rgba(20,20,24,0.08)] transition-[background-color,box-shadow] hover:bg-muted hover:shadow-[0_6px_14px_rgba(20,20,24,0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none dark:shadow-[0_4px_12px_rgba(0,0,0,0.28)]';

export function SiteAtlas({
  variant = 'label',
  className = '',
}: {
  variant?: 'label' | 'icon' | 'rail';
  className?: string;
}) {
  const [visited, setVisited] = useState(false);

  return (
    <Dialog.Root onOpenChange={open => { if (open) setVisited(true); }}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className={`${
            variant === 'rail'
              ? 'inline-flex h-12 min-w-[44px] shrink-0 items-center justify-center gap-1.5 border-l border-border/60 bg-transparent px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted/75 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none'
              : triggerBase
          } ${variant === 'icon' ? 'w-11 px-0' : ''} ${className}`}
          aria-label="Open site atlas"
          title="Open site atlas"
          onPointerEnter={warmAtlas}
          onFocus={warmAtlas}
          data-site-atlas-trigger
        >
          <Compass className="h-4 w-4" aria-hidden="true" />
          {variant !== 'icon' ? (
            <span className="hidden min-[420px]:inline">Atlas</span>
          ) : null}
        </button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay
          className="fixed inset-0 z-[70] bg-black/60 data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 motion-reduce:animate-none"
          data-site-atlas-overlay
        />
        <Dialog.Content
          className="fixed inset-0 z-[80] flex min-w-0 flex-col overflow-hidden bg-background text-foreground shadow-2xl outline-none [contain:layout_paint] data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 motion-reduce:animate-none sm:inset-4 sm:mx-auto sm:max-w-6xl sm:rounded-[1.5rem] sm:border sm:border-border/70 lg:inset-y-6"
          data-site-atlas
        >
          <header className="flex shrink-0 items-start gap-4 border-b border-border/70 bg-card/90 px-4 py-[max(1rem,env(safe-area-inset-top))] sm:px-6 sm:py-5">
            <div className="min-w-0 flex-1">
              <Dialog.Title className="text-3xl font-semibold tracking-[-0.03em]">
                Atlas
              </Dialog.Title>
              <Dialog.Description className="mt-1 max-w-2xl text-sm leading-5 text-muted-foreground">
                Routes, repositories, and external profiles.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border/70 bg-background hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                aria-label="Close site atlas"
                data-site-atlas-close
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </header>

          <Suspense fallback={<p role="status" className="p-4">Loading Atlas…</p>}>
            <AtlasGroups />
          </Suspense>
        </Dialog.Content>
      </Dialog.Portal>
      {visited && (
        <Suspense fallback={null}>
          <Toaster />
        </Suspense>
      )}
    </Dialog.Root>
  );
}
