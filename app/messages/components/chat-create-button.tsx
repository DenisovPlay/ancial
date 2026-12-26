'use client';

import { useEffect, useState } from 'react';
import Icon from '../../components/svg-icon';
import { cn } from '../../lib/cn';
import { IS_NATIVE_APP } from '../../lib/platform';

export function isChatCreateVisibleAtScroll(top: number, previousTop: number, visible: boolean) {
  if (top <= 10) return true;
  const delta = top - previousTop;
  return delta > 5 ? false : delta < -5 ? true : visible;
}

type Props = { label: string; onClick: () => void };

function ChatCreateButton({ label, onClick, visible, className }: Props & { visible: boolean; className: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      data-tip={label}
      aria-hidden={visible ? undefined : true}
      tabIndex={visible ? undefined : -1}
      className={cn(
        'right-3 z-20 h-14 w-14 items-center justify-center rounded-full bg-purple-600 text-white shadow-2xl hover:bg-purple-500 active:scale-95 duration-300 border border-zinc-600/30 cursor-pointer transition-[background-color,scale,opacity,translate,bottom] ease-in-out motion-reduce:transition-none',
        className,
        visible ? 'translate-y-0 opacity-100 scale-100' : 'translate-y-28 opacity-0 scale-90 pointer-events-none',
      )}
    >
      <Icon name="IC-plus-material" className="w-7 h-7 fill-white" />
    </button>
  );
}

export function DesktopChatCreateButton(props: Props & { visible: boolean }) {
  return <ChatCreateButton {...props} className="absolute bottom-3 hidden lg:flex" />;
}

export function MobileChatCreateButton({ playerActive, ...props }: Props & { playerActive: boolean }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 1023px)');
    const windowTop = () => Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
    let previousTop = windowTop();
    let userScrolled = false;

    const noteScrollIntent = () => {
      if (mobile.matches) userScrolled = true;
    };
    const noteScrollKey = (event: KeyboardEvent) => {
      if (!event.defaultPrevented && ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) {
        noteScrollIntent();
      }
    };
    const onScroll = () => {
      const top = windowTop();
      const before = previousTop;
      previousTop = top;
      // History restoration also sends scroll events. It must not animate the
      // button in or out before the user has touched the chat list.
      if (mobile.matches && userScrolled) setVisible(old => isChatCreateVisibleAtScroll(top, before, old));
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('touchmove', noteScrollIntent, { passive: true });
    window.addEventListener('wheel', noteScrollIntent, { passive: true });
    window.addEventListener('keydown', noteScrollKey);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('touchmove', noteScrollIntent);
      window.removeEventListener('wheel', noteScrollIntent);
      window.removeEventListener('keydown', noteScrollKey);
    };
  }, []);

  return (
    <ChatCreateButton
      {...props}
      visible={visible}
      className={cn(
        'fixed flex lg:hidden',
        IS_NATIVE_APP
          ? 'chat-create-button bottom-21'
          : playerActive ? 'bottom-32 max-lg:[html[data-player-in-nav]_&]:bottom-21' : 'bottom-21',
      )}
    />
  );
}
