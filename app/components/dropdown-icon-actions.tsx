'use client';

import { cn } from '../lib/cn';
import Icon from './svg-icon';

export type DropdownIconAction = {
  icon: string;
  key: string;
  label: string;
  onClick: () => void;
  danger?: boolean;
};

/** Compact icon row shared by Pulse and general dropdowns. */
export function DropdownIconActions({ actions, onClick }: { actions: DropdownIconAction[]; onClick?: () => void }) {
  if (actions.length === 0) return null;
  return (
    <div className={cn('grid w-full gap-1.5', actions.length >= 3 ? 'grid-cols-3' : actions.length === 2 ? 'grid-cols-2' : 'grid-cols-1')}>
      {actions.map((action) => (
        <button
          key={action.key}
          type="button"
          aria-label={action.label}
          data-tip={action.label}
          onClick={() => {
            action.onClick();
            onClick?.();
          }}
          className={cn(
            'flex h-10 min-w-0 w-full cursor-pointer items-center justify-center rounded-3xl border border-transparent bg-zinc-700/0 duration-150 hover:border-zinc-600/30 hover:bg-zinc-700/95 hover:shadow focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-zinc-400 active:scale-95',
            action.danger ? 'text-rose-400' : 'text-white',
          )}
        >
          <Icon name={action.icon} className="inline fill-current h-6 w-6" />
        </button>
      ))}
    </div>
  );
}
