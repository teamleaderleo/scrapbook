'use client';

import { useEffect, useState } from 'react';

const editions = ['Book', 'Large', 'Sans'] as const;
const preference = 'scrapbook:reading:type';

export function ReaderTools({ slug }: { slug: string }) {
  const [edition, setEdition] = useState<string>('Book');
  const [resume, setResume] = useState<HTMLElement | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-essay]');
    const body = root?.querySelector<HTMLElement>('[data-essay-body]');
    if (!root || !body) return;
    const key = 'scrapbook:reading:place:' + slug;
    const blocks = Array.from(body.children) as HTMLElement[];
    try {
      const saved = localStorage.getItem(preference);
      const place = Number(localStorage.getItem(key));
      if (saved && editions.some(item => item === saved)) {
        root.dataset.edition = saved;
        setEdition(saved);
      }
      setResume(place > 0 ? blocks[place] ?? null : null);
    } catch { /* Private browsing can disable storage. */ }
    setReady(true);

    let timer: number | undefined;
    function save() {
      if (!body?.isConnected) return;
      const bounds = body.getBoundingClientRect();
      if (bounds.top >= 0) return;
      try {
        if (bounds.bottom <= innerHeight + 8) {
          localStorage.removeItem(key);
          setResume(null);
          return;
        }
        const index = blocks.findIndex(block => block.getBoundingClientRect().bottom > 80);
        if (index > 0) {
          localStorage.setItem(key, String(index));
          setResume(blocks[index]);
        }
      } catch { /* Reading works without persistence. */ }
    }
    function schedule() {
      window.clearTimeout(timer);
      timer = window.setTimeout(save, 250);
    }
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('pagehide', save);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('pagehide', save);
    };
  }, [slug]);

  if (!ready) return null;
  return (
    <div role="group" aria-label="Reading options">
      {editions.map(name => (
        <button key={name} aria-pressed={edition === name} onClick={() => {
          const root = document.querySelector<HTMLElement>('[data-essay]');
          if (root) root.dataset.edition = name;
          setEdition(name);
          try { localStorage.setItem(preference, name); } catch { /* Session only. */ }
        }}>{name}</button>
      ))}
      <button onClick={() => window.print()}>Print</button>
      {resume && <button onClick={() => {
        resume.setAttribute('tabindex', '-1');
        resume.focus({ preventScroll: true });
        resume.scrollIntoView({ block: 'start' });
      }}>Resume ↓</button>}
    </div>
  );
}
