import { createRoot, hydrateRoot } from 'react-dom/client';
import { WorkbenchBrowser } from '@/components/discovery/workbench-browser';
import { KnowledgeBrowser } from '@/components/discovery/knowledge-browser';
import { startReading } from './shared';

startReading();
const container = document.querySelector<HTMLElement>('[data-browse-items]')!;
const items = JSON.parse(container.dataset.browseItems!);
const browser =
  location.pathname === '/desk' ? (
    <WorkbenchBrowser entries={items} />
  ) : (
    <KnowledgeBrowser trunks={items} />
  );

// Filtered visits may have a different list from the unfiltered static HTML.
if (location.search) {
  container.replaceChildren();
  createRoot(container).render(browser);
} else {
  hydrateRoot(container, browser);
}
