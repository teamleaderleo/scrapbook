'use client';

import { Compass } from 'lucide-react';
import { lazy, Suspense, useRef, useState } from 'react';

const loadGroups = () => import('./site-atlas-groups');
const AtlasPanel = lazy(() =>
  loadGroups().then((module) => ({ default: module.AtlasPanel }))
);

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
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<boolean | null>(null);

  return (
    <>
      <button
        ref={trigger}
        aria-haspopup="dialog"
        aria-expanded={!!open}
        onClick={() => setOpen(true)}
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
      {open !== null && (
        <Suspense
          fallback={
            <span role="status" className="sr-only">
              Loading Atlas…
            </span>
          }
        >
          <AtlasPanel open={open} setOpen={setOpen} trigger={trigger} />
        </Suspense>
      )}
    </>
  );
}
