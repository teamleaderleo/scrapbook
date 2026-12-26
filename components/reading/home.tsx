import { hydrateRoot, createRoot } from 'react-dom/client';
import { RECENT_CHANGE_EVENT } from '@/lib/discovery';
import { RecentItems } from '@/components/discovery/recent-items';
import { ScrapbookPet } from '@/components/home/scrapbook-pet';
import { OperatorConsole } from '@/components/operator/operator-console';
import { island, startReading } from './shared';

startReading('/');
hydrateRoot(island('operator'), <OperatorConsole mode="featured" />);
hydrateRoot(island('pet'), <ScrapbookPet />);
createRoot(island('recent')).render(<RecentItems />);
window.addEventListener('pageshow', event => {
  if (event.persisted) window.dispatchEvent(new Event(RECENT_CHANGE_EVENT));
});
