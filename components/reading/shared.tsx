import { useEffect } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { inject, pageview } from '@vercel/analytics';
import { injectSpeedInsights } from '@vercel/speed-insights';
import { ServiceWorkerCleanup } from '@/app/service-worker-cleanup';
import { ThemeProvider } from '@/components/theme-provider';
import { SiteNavBar } from '@/components/site-nav-interactive';
import {
  NavigationFeedback,
  cancelNavigationFeedback,
} from '@/components/navigation-feedback';
import { SiteSearch } from '@/components/discovery/site-search';

export function island(name: string) {
  const element = document.querySelector<HTMLElement>(
    `[data-island="${name}"]`
  );
  if (!element) throw new Error(`Missing island ${name}`);
  return element;
}

// Preact hydrates events but preserves server attributes. Publish readiness
// after the search and navigation listeners have mounted.
function ReadingReady() {
  useEffect(() => {
    island('nav')
      .querySelector('nav')
      ?.setAttribute('data-site-nav-ready', 'true');
  }, []);
  return null;
}

export function startReading() {
  const route = document.body.dataset.readingRoute!;
  hydrateRoot(
    island('nav'),
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <SiteNavBar />
      <SiteSearch />
      <NavigationFeedback />
      <ServiceWorkerCleanup />
      <ReadingReady />
    </ThemeProvider>
  );
  window.addEventListener('pageshow', event => {
    if (event.persisted) cancelNavigationFeedback();
  });
  inject({ mode: 'production', disableAutoTrack: true });
  pageview({ route, path: location.pathname });
  injectSpeedInsights({ route });
}
