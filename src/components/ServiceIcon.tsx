import {
  HeartHandshake,
  ScanLine,
  ShieldCheck,
  Smile,
  Sparkles,
  Spline,
} from 'lucide-react';
import type { ServiceIconName } from '@shared/clinicConfig';

export function ServiceIcon({
  name,
  className = 'h-5 w-5',
}: {
  name: ServiceIconName;
  className?: string;
}) {
  switch (name) {
    case 'shield':
      return <ShieldCheck className={className} aria-hidden="true" />;
    case 'sparkles':
      return <Sparkles className={className} aria-hidden="true" />;
    case 'scan':
      return <ScanLine className={className} aria-hidden="true" />;
    case 'align':
      return <Spline className={className} aria-hidden="true" />;
    case 'heart':
      return <HeartHandshake className={className} aria-hidden="true" />;
    case 'smile':
    default:
      return <Smile className={className} aria-hidden="true" />;
  }
}
