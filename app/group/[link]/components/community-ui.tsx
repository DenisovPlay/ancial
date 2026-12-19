'use client';

import { AnimatePresence, m, useReducedMotion } from 'framer-motion';
import { useState, useSyncExternalStore, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';

import { Dropdown, DropdownItem } from '../../../components/navigation';
import Icon from '../../../components/svg-icon';
import { cn } from '../../../lib/cn';

/** Общие кирпичики управления сообществом. Инпуты и кнопки — копия из «Настройки → Аккаунт». */

export const rowClass = 'flex items-center gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3';

const inputClass = 'bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 pl-2 placeholder-zinc-600';
const wrapClass = 'flex items-center bg-zinc-800/90 rounded-full w-full p-1 h-12 z-10 border border-zinc-600/30';

function Label({ children }: { children?: ReactNode }) {
  return children ? <span className="text-zinc-400 pl-4 z-20">{children}</span> : null;
}

type TextInputProps = InputHTMLAttributes<HTMLInputElement> & { label?: string; prefix?: string };

export function TextInput({ className, label, prefix, ...props }: TextInputProps) {
  return (
    <div className={cn('flex flex-col w-full', className)}>
      <Label>{label}</Label>
      <div className={cn(wrapClass, label && '-mt-3')}>
        {prefix ? <span className="pl-2 text-zinc-500 select-none">{prefix}</span> : null}
        <input type="text" autoComplete="off" aria-label={label} {...props} className={cn(inputClass, prefix && '!pl-0.5')} />
      </div>
    </div>
  );
}

export function TextArea({ label, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <div className="flex flex-col w-full">
      <Label>{label}</Label>
      <div className={cn('flex bg-zinc-800/90 rounded-3xl w-full p-1 z-10 border border-zinc-600/30', label && '-mt-3')}>
        <textarea aria-label={label} {...props} className={cn(inputClass, 'min-h-24 resize-none pr-2 py-2')} />
      </div>
    </div>
  );
}

const DESKTOP_QUERY = '(min-width: 1024px)';
const subscribeDesktop = (callback: () => void) => {
  const query = window.matchMedia(DESKTOP_QUERY);
  query.addEventListener('change', callback);
  return () => query.removeEventListener('change', callback);
};

/** ПК-раскладка (меню сбоку) или телефонная (экраны со стрелкой «назад»). */
export function useIsDesktop() {
  return useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP_QUERY).matches, () => false);
}

/** Единые параметры перехода между экранами и видами: на ПК только затухание, на телефоне ещё и сдвиг. */
export const SCREEN_TRANSITION = { duration: 0.2, ease: [0.32, 0.72, 0, 1] } as const;

export function useScreenSlide() {
  const isDesktop = useIsDesktop();
  const reduceMotion = useReducedMotion();
  return reduceMotion || isDesktop ? 0 : 24;
}

/**
 * Переход между видами внутри раздела (список → форма). Тот же эффект, что у смены раздела.
 * При первом показе не анимируется (раздел уже анимирует модалка), состояние редактора выше не сбрасывается.
 */
export function ViewTransition({ children, className, forward, viewKey }: { children: ReactNode; className?: string; forward: boolean; viewKey: string }) {
  const slide = useScreenSlide();
  return (
    <AnimatePresence initial={false}>
      <m.div
        key={viewKey}
        initial={{ opacity: 0, x: forward ? slide : -slide }}
        animate={{ opacity: 1, x: 0 }}
        transition={SCREEN_TRANSITION}
        className={className}
      >
        {children}
      </m.div>
    </AnimatePresence>
  );
}

/** Группа строк с разделителями (права, переключатели) — карточка как в настройках. */
export function Card({ children }: { children: ReactNode }) {
  return <div className="flex flex-col divide-y divide-zinc-600/30 overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-900">{children}</div>;
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <h4 className="px-3 text-sm font-semibold text-zinc-400">{children}</h4>;
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { size?: 'md' | 'sm'; variant?: 'primary' | 'secondary' | 'danger' };

export function Button({ className, size = 'md', type = 'button', variant = 'primary', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      {...props}
      className={cn(
        'border border-zinc-600/30 cursor-pointer flex items-center justify-center gap-3 px-4 py-2 duration-300 active:scale-95 rounded-full w-full shadow disabled:cursor-not-allowed disabled:active:scale-100',
        size === 'md' ? 'text-lg' : 'text-base',
        variant === 'primary' && 'bg-purple-700 hover:bg-purple-800 text-zinc-100 disabled:bg-purple-950 disabled:text-zinc-500 disabled:hover:bg-purple-950',
        variant === 'secondary' && 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100 disabled:bg-zinc-800 disabled:text-zinc-500 disabled:hover:bg-zinc-800',
        variant === 'danger' && 'bg-red-950 text-red-300 hover:bg-red-600 hover:text-white disabled:text-red-900 disabled:hover:bg-red-950 disabled:hover:text-red-900',
        className,
      )}
    />
  );
}

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'title'> & { danger?: boolean; icon: string; label: string };

export function IconButton({ className, danger, icon, label, type = 'button', ...props }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      data-tip={label}
      {...props}
      className={cn(
        'flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full duration-300 active:scale-95 disabled:cursor-not-allowed disabled:opacity-30 disabled:active:scale-100',
        danger ? 'bg-red-600/20 text-red-300 hover:bg-red-600 hover:text-white' : 'bg-zinc-700 text-zinc-100 hover:bg-zinc-600',
        className,
      )}
    >
      <Icon name={icon} className="h-5 w-5 fill-current" />
    </button>
  );
}

/** Строка-переключатель — тот же свитч, что в «Приватности». Кладётся в <Card>. */
export function Switch({ checked, disabled, label, onChange }: { checked: boolean; disabled?: boolean; label: string; onChange: (checked: boolean) => void }) {
  return (
    <label className={cn('flex items-center justify-between gap-3 p-3', disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer')}>
      <span className="min-w-0 flex-1 text-sm text-zinc-200">{label}</span>
      <span className="relative inline-flex items-center">
        <input className="peer sr-only" type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
        <span className="group peer relative h-6 w-10 rounded-full bg-zinc-800 transition-[background-color,border-radius,height,left,scale,top,transform,translate,width] ease-[ease] duration-300 after:absolute after:left-0 after:top-0 after:flex after:h-6 after:w-6 after:items-center after:justify-center after:rounded-full after:bg-red-500 after:transition after:ease-[ease] after:duration-300 peer-checked:after:translate-x-4 peer-checked:after:bg-green-500 peer-hover:after:scale-105" />
      </span>
    </label>
  );
}

export type SegmentedOption<T extends string> = { label: string; tone?: 'allow' | 'deny' | 'default'; value: T };

/** Переключатель из 2–3 вариантов в ряд (наследовать / разрешить / запретить). */
export function Segmented<T extends string>({ onChange, options, value }: { onChange: (value: T) => void; options: SegmentedOption<T>[]; value: T }) {
  return (
    <div role="radiogroup" className="grid grid-flow-col auto-cols-fr gap-1.5">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'cursor-pointer rounded-full px-3 py-1.5 text-xs duration-300 active:scale-95',
              active
                ? option.tone === 'deny' ? 'bg-red-600 text-white' : option.tone === 'allow' ? 'bg-green-600 text-white' : 'bg-purple-600 text-white'
                : 'bg-zinc-700 text-zinc-300 hover:bg-zinc-600',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export type SelectOption<T extends string> = { color?: string; label: string; value: T };

/** Выпадающий список на нашем Dropdown (стекло glass-menu) вместо нативного <select>; поле — как инпуты аккаунта. */
export function Select<T extends string>({ ariaLabel, label, onChange, options, placeholder, value }: { ariaLabel?: string; label?: string; onChange: (value: T) => void; options: SelectOption<T>[]; placeholder?: string; value: T }) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);

  return (
    <div className="flex flex-col w-full">
      <Label>{label}</Label>
      <Dropdown
        open={open}
        onOpenChange={setOpen}
        renderTrigger={false}
        position="bottom"
        align="start"
        width="auto"
        wrapperClassName={cn('w-full z-10', label && '-mt-3')}
        menuClassName="!w-full max-h-64 !overflow-y-auto"
        customTrigger={
          <button
            type="button"
            aria-label={ariaLabel ?? label}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="flex h-12 w-full cursor-pointer items-center gap-3 rounded-full border border-zinc-600/30 bg-zinc-800/90 p-1 pl-3 text-left transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700/60 active:scale-95"
          >
            {selected?.color ? <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: selected.color }} /> : null}
            <span className={cn('min-w-0 flex-1 truncate', selected ? 'text-zinc-100' : 'text-zinc-600')}>{selected?.label ?? placeholder ?? ''}</span>
            <Icon name="IC-chevron-down" className={cn('mr-2 h-5 w-5 shrink-0 fill-zinc-500 duration-300', open && 'rotate-180')} />
          </button>
        }
      >
        {options.map((option) => {
          const isSelected = option.value === value;
          return (
            <DropdownItem
              key={option.value}
              onClick={() => onChange(option.value)}
              className={cn('text-sm', isSelected && '!bg-zinc-700/80')}
              iconNode={
                option.color
                  ? <span className="flex h-6 w-6 items-center justify-center"><span className="h-3 w-3 rounded-full" style={{ backgroundColor: option.color }} /></span>
                  : isSelected
                    ? <Icon name="IC-check" className="h-6 w-6 fill-purple-400" />
                    : <span className="h-6 w-6" />
              }
            >
              {option.label}
            </DropdownItem>
          );
        })}
      </Dropdown>
    </div>
  );
}
