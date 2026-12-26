import { hydrateRoot } from 'react-dom/client';
import { OperatorConsole } from '@/components/operator/operator-console';
import { island, startReading } from './shared';

startReading();
hydrateRoot(island('operator'), <OperatorConsole />);
