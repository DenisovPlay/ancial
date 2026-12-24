import AppImage from '../components/app-image';
import { cn } from '../lib/cn';

export default function ZyntLogo({ className }: { className?: string }) {
  return <AppImage skeleton={false} width={358} height={154} alt="ZYNT" className={cn('w-28 shrink-0', className)} src="/img/logos/zynt.svg" />;
}
