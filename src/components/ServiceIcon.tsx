import {
  HeartHandshake,
  Layers,
  ScanLine,
  ShieldCheck,
  Smile,
  Sparkles,
  Spline,
  Stethoscope,
  Zap,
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
    case 'layers':
      return <Layers className={className} aria-hidden="true" />;
    case 'stethoscope':
      return <Stethoscope className={className} aria-hidden="true" />;
    case 'zap':
      return <Zap className={className} aria-hidden="true" />;
    case 'smile':
    default:
      return <Smile className={className} aria-hidden="true" />;
  }
}
