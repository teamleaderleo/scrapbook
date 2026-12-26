import { ReaderTools } from './reader-tools';
import { createRoot } from 'react-dom/client';
import { RememberVisit } from '@/components/discovery/recent-items';
import { island, startReading } from './shared';

startReading();
createRoot(island('visit')).render(<RememberVisit href={location.pathname} />);

const tools = document.querySelector<HTMLElement>('[data-reader-tools]');
if (tools?.dataset.readerTools) {
  createRoot(tools).render(<ReaderTools slug={tools.dataset.readerTools} />);
}
