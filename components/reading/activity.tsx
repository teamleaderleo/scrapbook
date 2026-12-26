import { hydrateRoot } from 'react-dom/client';
import { ActivityFieldLab } from '@/components/labs/activity-field-lab';
import { island, startReading } from './shared';

startReading();
hydrateRoot(island('activity'), <ActivityFieldLab />);
