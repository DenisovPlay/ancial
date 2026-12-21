import type { ReactNode } from 'react';

import { cn } from '../lib/cn';
import AppImage from './app-image';

export default function ZippyEmptyState({ image, title, description, action, className }: {
  image: string;
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div data-zippy-empty className={cn('flex w-full min-w-0 flex-col items-center justify-center gap-3 px-3 py-6 text-center', className)}>
      <AppImage skeleton={false} src={image} alt="" width={192} height={192} className="aspect-square h-auto w-48 max-w-full shrink-0 object-contain" />
      {title || description ? (
        <div className="flex w-full max-w-md flex-col gap-1">
          {title ? <p data-zippy-title className="text-base leading-snug font-black text-zinc-100">{title}</p> : null}
          {description ? <p data-zippy-description className="text-sm leading-snug font-medium text-zinc-400">{description}</p> : null}
        </div>
      ) : null}
      {action}
    </div>
  );
}
