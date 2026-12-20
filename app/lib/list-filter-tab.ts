import { cn } from './cn';

export function listFilterTabClass(active: boolean, size: 'default' | 'compact' = 'default') {
  return cn(
    'glass-panel [--glass-alpha:0] [--glass-sat:2] flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-zinc-600/30 px-3 duration-300 active:scale-95',
    size === 'compact' ? 'py-1.5 text-sm' : 'py-2 text-lg',
    active ? 'bg-zinc-700/80 text-white shadow' : 'bg-zinc-900/20 text-zinc-300 hover:bg-zinc-700 hover:text-white',
  );
}
