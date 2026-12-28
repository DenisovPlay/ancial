'use client';

import Link from "@/app/components/app-link";
import AppImage from './app-image';
import React, { useCallback, useState, useRef, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { useLivePathname as usePathname } from '../lib/use-live-pathname';
import { useAuth } from '../context/AuthContext';
import { AncialAPI } from '../lib/api-v2';
import { normalizeAvatarUrl } from '../lib/avatar';
import { useAppearanceMotion } from '../lib/use-appearance';
import { cn } from '../lib/cn';
import { m, AnimatePresence, useMotionValue, useSpring, useMotionTemplate } from 'framer-motion';
import { useMotionReady } from './motion-provider';
import Icon from './svg-icon';
import { setNavDock } from '../lib/nav-dock';
import { PulsePlayerRail } from '../pulse/player/pulse-player-rail';
import { usesPulseBottomPlayerOnDesktop } from '../pulse/player/pulse-player-visibility';

export const NavItem = ({
  href,
  icon,
  imgSrc,
  onClick,
  isActive,
  badgeCount,
  content,
  style,
  ariaLabel,
}: {
  href?: string;
  icon?: string;
  imgSrc?: string;
  onClick?: () => void;
  isActive?: boolean;
  badgeCount?: number;
  /** Своё содержимое вместо иконки/аватара (обложка в плеере под навигацией). */
  content?: React.ReactNode;
  /** Например, --nav-active-bg: цвет активного круга (Play в цвет трека). */
  style?: React.CSSProperties;
  ariaLabel?: string;
}) => {
  const pathname = usePathname();
  const active = isActive !== undefined
    ? isActive
    : Boolean(
      href && (
        pathname === href ||
        (href !== '/' && href !== '/cinema' && pathname?.startsWith(`${href}/`))
      ),
    );

  // Отзывчивые эффекты (магнит, блик, «желе») — настройка «Интерфейс → Анимации», не режим стекла.
  const responsive = useAppearanceMotion().nav;

  const itemRef = useRef<HTMLDivElement | null>(null);
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const rawScaleX = useMotionValue(1);
  const rawScaleY = useMotionValue(1);
  const mouseX = useMotionValue(-100);
  const mouseY = useMotionValue(-100);
  // Press animation values (replaces whileTap — whileTap gets stuck on iOS Safari)
  const pressScaleX = useMotionValue(1);
  const pressScaleY = useMotionValue(1);

  const springX = useSpring(rawX, { stiffness: 420, damping: 22 });
  const springY = useSpring(rawY, { stiffness: 420, damping: 22 });
  const springPressScaleX = useSpring(pressScaleX, { stiffness: 500, damping: 30 });
  const springPressScaleY = useSpring(pressScaleY, { stiffness: 500, damping: 30 });

  const itemSheen = useMotionTemplate`radial-gradient(45px circle at ${mouseX}px ${mouseY}px, rgba(255, 255, 255, 0.20), transparent 70%)`;

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!responsive) return;
    const el = itemRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const relY = e.clientY - rect.top;
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const dx = relX - centerX;
    const dy = relY - centerY;

    mouseX.set(relX);
    mouseY.set(relY);

    rawX.set(Math.max(-2.5, Math.min(2.5, dx * 0.08)));
    rawY.set(Math.max(-2.5, Math.min(2.5, dy * 0.08)));

    const distNorm = Math.min(1, Math.hypot(dx, dy) / Math.max(centerX, centerY));
    rawScaleX.set(1 + distNorm * 0.015);
    rawScaleY.set(1 - distNorm * 0.012);
  };

  const handleMouseLeave = () => {
    if (!responsive) return;
    rawX.set(0);
    rawY.set(0);
    rawScaleX.set(1);
    rawScaleY.set(1);
    mouseX.set(-100);
    mouseY.set(-100);
  };

  const handlePressStart = () => {
    if (!responsive) return;
    pressScaleX.set(1.05);
    pressScaleY.set(0.90);
  };

  const handlePressEnd = () => {
    if (!responsive) return;
    pressScaleX.set(1);
    pressScaleY.set(1);
  };

  const className = `relative w-14 h-14 ${imgSrc || content ? `p-0` : `p-1`} cursor-pointer flex items-center justify-center rounded-full border duration-300 ${active
    ? "bg-[var(--nav-active-bg,rgb(63_63_70/0.9))] border-zinc-600/30"
    : "hover:bg-zinc-700/95 border-transparent hover:border-zinc-600/30"
    } ${!responsive ? 'active:scale-95' : ''}`;

  const avatarSrc = imgSrc ? normalizeAvatarUrl(imgSrc) : '';

  const innerContent = (
    <>
      {/* Specular sheen inside round NavItem in full glass mode */}
      {responsive && (
        <span className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-full">
          <m.div
            className="absolute inset-0 rounded-full opacity-80"
            style={{ background: itemSheen }}
          />
        </span>
      )}
      <div className="relative z-10 flex items-center justify-center w-full h-full">
        {content ? content : avatarSrc ? (
          <AppImage
            src={avatarSrc}
            alt="Avatar"
            width={56}
            height={56}
            preload
            className="w-14 h-14 rounded-full object-cover"
          />
        ) : icon ? (
          <Icon name={icon} className="w-8 h-8 fill-white" />
        ) : null}
      </div>
      <AnimatePresence initial={false}>
        {badgeCount && badgeCount > 0 ? (
          <m.span
            key="nav-badge"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className={cn(
              'pointer-events-none absolute min-w-[18px] h-4.5 px-1 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-zinc-900 shadow-md z-20',
              imgSrc ? 'top-0 right-0' : 'top-1 right-1',
            )}
          >
            <span key={badgeCount} className="inline-block animate-badge-pop">
              {badgeCount > 99 ? '99+' : badgeCount}
            </span>
          </m.span>
        ) : null}
      </AnimatePresence>
    </>
  );

  if (href) {
    return (
      <m.div
        ref={itemRef}
        onMouseMove={responsive ? handleMouseMove : undefined}
        onMouseLeave={responsive ? handleMouseLeave : undefined}
        onTouchEnd={responsive ? handleMouseLeave : undefined}
        onTouchCancel={responsive ? handleMouseLeave : undefined}
        onPointerDown={responsive ? handlePressStart : undefined}
        onPointerUp={responsive ? handlePressEnd : undefined}
        onPointerCancel={responsive ? handlePressEnd : undefined}
        onPointerLeave={responsive ? handlePressEnd : undefined}
        style={
          responsive
            ? {
              x: springX,
              y: springY,
              scaleX: springPressScaleX,
              scaleY: springPressScaleY,
            }
            : undefined
        }
      >
        <Link href={href} className={className} onClick={onClick} style={style} aria-label={ariaLabel}>
          {innerContent}
        </Link>
      </m.div>
    );
  }

  return (
    <m.div
      ref={itemRef}
      onMouseMove={responsive ? handleMouseMove : undefined}
      onMouseLeave={responsive ? handleMouseLeave : undefined}
      onTouchEnd={responsive ? handleMouseLeave : undefined}
      onTouchCancel={responsive ? handleMouseLeave : undefined}
      onPointerDown={responsive ? handlePressStart : undefined}
      onPointerUp={responsive ? handlePressEnd : undefined}
      onPointerCancel={responsive ? handlePressEnd : undefined}
      onPointerLeave={responsive ? handlePressEnd : undefined}
      style={
        responsive
          ? {
            x: springX,
            y: springY,
            scaleX: springPressScaleX,
            scaleY: springPressScaleY,
          }
          : undefined
      }
    >
      <button type="button" onClick={onClick} className={className} style={style} aria-label={ariaLabel}>
        {innerContent}
      </button>
    </m.div>
  );
};

/**
 * Анимация появления меню — общая для Dropdown и кастомных выпадашек (селекты, пикеры):
 * пружина с blur при включённых «Интерфейс → Анимации → меню», иначе короткий easeOut.
 */
export function getDropdownMotionProps(responsive: boolean) {
  return {
    initial: { opacity: 0, scale: 0.94 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 0.94 },
    transition: responsive
      ? { type: 'spring' as const, stiffness: 420, damping: 28, mass: 0.8 }
      : { duration: 0.18, ease: 'easeOut' as const },
  };
}

/**
 * Открытое меню. Motion-значения, пружины и блик живут здесь, а не в Dropdown: закрытых меню
 * на странице сотни (по одному на каждое сообщение чата), и подписки им не нужны.
 */
export function DropdownMenuPanel({
  children,
  className,
  responsive,
  style,
}: {
  children: React.ReactNode;
  className: string;
  responsive: boolean;
  /** Позиция слоя (fixed-портал полей формы). */
  style?: React.CSSProperties;
}) {
  const menuContainerRef = useRef<HTMLDivElement>(null);

  // Меню не должно уезжать за край экрана: после открытия сдвигаем его по горизонтали
  // внутрь окна с отступом 12px. offsetLeft/offsetWidth не зависят от scale-анимации появления.
  useLayoutEffect(() => {
    const el = menuContainerRef.current;
    if (!el) return;
    const gutter = 12;
    // Шире экрана (min-w-max у width="auto" с длинным текстом) — сужаем, текст переносится.
    const maxWidth = window.innerWidth - gutter * 2;
    if (el.offsetWidth > maxWidth) {
      el.style.minWidth = '0px';
      el.style.maxWidth = `${maxWidth}px`;
    }
    // Позиция без scale-анимации появления: от родителя-обёртки (он не масштабируется).
    const parent = el.offsetParent instanceof HTMLElement ? el.offsetParent : null;
    const left = (parent ? parent.getBoundingClientRect().left : 0) + el.offsetLeft;
    const right = left + el.offsetWidth;
    // Двигаем, только если меню реально вылезает за экран: стоящее у края штатно не трогаем.
    let shift = 0;
    if (right > window.innerWidth) shift = window.innerWidth - gutter - right;
    if (left + shift < 0) shift = gutter - left;
    if (shift) el.style.translate = `${shift}px 0`;
  }, []);

  // Liquid glass cursor tracking for menu container
  const mouseX = useMotionValue(-200);
  const mouseY = useMotionValue(-200);

  // Micro magnetic elastic pull on the menu container (max +/- 1.5px)
  const rawMenuX = useMotionValue(0);
  const rawMenuY = useMotionValue(0);
  const menuSpringX = useSpring(rawMenuX, { stiffness: 350, damping: 25 });
  const menuSpringY = useSpring(rawMenuY, { stiffness: 350, damping: 25 });

  const sheenBackground = useMotionTemplate`radial-gradient(140px circle at ${mouseX}px ${mouseY}px, rgba(255, 255, 255, 0.09), rgba(255, 255, 255, 0.01) 40%, transparent 80%)`;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!responsive || !menuContainerRef.current) return;
    const rect = menuContainerRef.current.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const relY = e.clientY - rect.top;
    mouseX.set(relX);
    mouseY.set(relY);

    // Мягкое микро-смещение меню к курсору (не более 1.5px)
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const dx = relX - centerX;
    const dy = relY - centerY;
    rawMenuX.set(Math.max(-1.5, Math.min(1.5, dx * 0.015)));
    rawMenuY.set(Math.max(-1.5, Math.min(1.5, dy * 0.015)));
  };

  const handleMouseLeave = () => {
    if (!responsive) return;
    mouseX.set(-200);
    mouseY.set(-200);
    rawMenuX.set(0);
    rawMenuY.set(0);
  };

  return (
    <m.div
      ref={menuContainerRef}
      onMouseMove={responsive ? handleMouseMove : undefined}
      onMouseLeave={responsive ? handleMouseLeave : undefined}
      onTouchEnd={responsive ? handleMouseLeave : undefined}
      onTouchCancel={responsive ? handleMouseLeave : undefined}
      {...getDropdownMotionProps(responsive)}
      style={
        responsive
          ? {
            ...style,
            x: menuSpringX,
            y: menuSpringY,
          }
          : style
      }
      data-dropdown-menu="true"
      className={className}
    >
      {/* Apple Liquid Glass Specular Sheen (только в режиме "Полное") */}
      {responsive && (
        <m.div
          className="pointer-events-none absolute inset-0 z-0 rounded-3xl opacity-80"
          style={{
            background: sheenBackground,
          }}
        />
      )}
      {children}
    </m.div>
  );
}

/** Сколько места нужно меню вверх/вниз, чтобы не разворачиваться. */
const DROPDOWN_ROOM_PX = 340;

type DropdownProps = {
  activePaths?: string[];
  align?: 'start' | 'end' | 'center';
  badgeCount?: number;
  children: React.ReactNode;
  closeOnChildClick?: boolean;
  customTrigger?: React.ReactNode;
  direction?: 'row' | 'col';
  icon?: string;
  imgSrc?: string;
  menuClassName?: string;
  onOpenChange?: (open: boolean) => void;
  open?: boolean;
  portal?: boolean;
  position?: 'left' | 'right' | 'top' | 'bottom';
  renderTrigger?: boolean;
  triggerAriaLabel?: string;
  triggerClassName?: string;
  triggerDisabled?: boolean;
  triggerIcon?: string;
  triggerNode?: React.ReactNode;
  triggerSize?: 'default' | 'sm';
  width?: 'default' | 'auto';
  wrapperClassName?: string;
  wrapperStyle?: React.CSSProperties;
};

export const Dropdown = ({
  icon,
  imgSrc,
  badgeCount,
  position: requestedPosition = 'right',
  align = 'start',
  direction = 'col',
  activePaths = [],
  children,
  customTrigger,
  triggerSize = 'default',
  triggerIcon,
  triggerAriaLabel = 'Open menu',
  triggerClassName,
  triggerNode,
  menuClassName,
  width = 'default',
  closeOnChildClick = true,
  onOpenChange,
  open,
  portal = false,
  renderTrigger = true,
  triggerDisabled = false,
  wrapperClassName,
  wrapperStyle,
}: DropdownProps) => {
  const pathname = usePathname();
  const [internalOpen, setInternalOpen] = useState(false);
  // Меню вверх/вниз разворачивается в сторону, где больше места (последний пост страницы — меню не уходит за экран).
  const [flipped, setFlipped] = useState(false);
  const position = flipped && (requestedPosition === 'top' || requestedPosition === 'bottom')
    ? (requestedPosition === 'top' ? 'bottom' : 'top')
    : requestedPosition;
  const dropdownRef = useRef<HTMLDivElement>(null);
  const portalContainerRef = useRef<HTMLDivElement>(null);
  const [portalStyle, setPortalStyle] = useState<React.CSSProperties | null>(null);
  const isControlled = typeof open === 'boolean';
  const isOpen = isControlled ? open : internalOpen;

  // Эффект Apple Liquid Glass активен эксклюзивно для режима "Полное"
  // Отзывчивые эффекты (магнит, блик, «желе») — настройка «Интерфейс → Анимации», не режим стекла.
  const responsive = useAppearanceMotion().menu;

  const setOpen = useCallback((nextOpen: boolean) => {
    if (!isControlled) {
      setInternalOpen(nextOpen);
    }
    onOpenChange?.(nextOpen);
  }, [isControlled, onOpenChange]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(target) &&
        !(portalContainerRef.current && portalContainerRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside, { passive: true });
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isOpen, setOpen]);

  const computePortalStyle = useCallback((resolvedPos: 'left' | 'right' | 'top' | 'bottom'): React.CSSProperties | null => {
    const el = dropdownRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const gap = 12;
    if (resolvedPos === 'top') {
      return {
        bottom: window.innerHeight - rect.top + gap,
        ...(align === 'end'
          ? { right: Math.max(12, window.innerWidth - rect.right) }
          : align === 'center'
            ? { left: rect.left + rect.width / 2, transform: 'translateX(-50%)' }
            : { left: Math.max(12, rect.left) }),
      };
    }
    if (resolvedPos === 'bottom') {
      return {
        top: rect.bottom + gap,
        ...(align === 'end'
          ? { right: Math.max(12, window.innerWidth - rect.right) }
          : align === 'center'
            ? { left: rect.left + rect.width / 2, transform: 'translateX(-50%)' }
            : { left: Math.max(12, rect.left) }),
      };
    }
    if (resolvedPos === 'left') {
      return {
        right: Math.max(12, window.innerWidth - rect.left + gap),
        ...(align === 'end' ? { bottom: window.innerHeight - rect.bottom } : { top: rect.top }),
      };
    }
    return {
      left: rect.right + gap,
      ...(align === 'end' ? { bottom: window.innerHeight - rect.bottom } : { top: rect.top }),
    };
  }, [align]);

  useEffect(() => {
    if (!portal || !isOpen) return;
    const sync = () => setPortalStyle(computePortalStyle(position));
    const raf = requestAnimationFrame(sync);
    window.addEventListener('resize', sync);
    document.addEventListener('scroll', sync, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', sync);
      document.removeEventListener('scroll', sync, { capture: true });
    };
  }, [computePortalStyle, isOpen, portal, position]);

  // Вычисляем позицию дропдауна относительно кнопки (сверху, снизу, слева, справа)
  const getPositionClasses = () => {
    switch (position) {
      case 'right':
        return `left-full ${align === 'start' ? 'top-0' : align === 'end' ? 'bottom-0' : 'top-1/2 -translate-y-1/2'} ml-3`;
      case 'left':
        return `right-full ${align === 'start' ? 'top-0' : align === 'end' ? 'bottom-0' : 'top-1/2 -translate-y-1/2'} mr-3`;
      case 'top':
        return `bottom-full ${align === 'start' ? 'left-0' : align === 'end' ? 'right-0' : 'left-1/2 -translate-x-1/2'} mb-3`;
      case 'bottom':
        return `top-full ${align === 'start' ? 'left-0' : align === 'end' ? 'right-0' : 'left-1/2 -translate-x-1/2'} mt-3`;
      default:
        return 'left-full top-0 ml-3';
    }
  };

  // Вычисляем точку трансформации для красивой анимации вылета
  const getOriginClass = () => {
    if (position === 'right') return align === 'start' ? 'origin-top-left' : align === 'end' ? 'origin-bottom-left' : 'origin-left';
    if (position === 'left') return align === 'start' ? 'origin-top-right' : align === 'end' ? 'origin-bottom-right' : 'origin-right';
    if (position === 'top') return align === 'start' ? 'origin-bottom-left' : align === 'end' ? 'origin-bottom-right' : 'origin-bottom';
    if (position === 'bottom') return align === 'start' ? 'origin-top-left' : align === 'end' ? 'origin-top-right' : 'origin-top';
    return 'origin-center';
  };

  const isActive = activePaths.some(path => pathname === path || pathname?.startsWith(path + '/'));
  const isCompactTrigger = triggerSize === 'sm';
  const compactTriggerIcon = triggerIcon ?? icon ?? 'IC-more';
  const widthClasses =
    direction === 'row'
      ? 'w-max items-center'
      : width === 'auto'
        ? 'w-auto min-w-max items-start'
        : 'w-48';

  // Клик по пункту меню закрывает его (если не отключено) — оборачиваем onClick детей.
  const wrappedChildren = isOpen ? React.Children.map(children, (child) => {
    if (React.isValidElement<{ onClick?: () => void }>(child)) {
      return React.cloneElement(child, {
        onClick: () => {
          if (child.props.onClick) child.props.onClick();
          if (closeOnChildClick) {
            setOpen(false);
          }
        }
      });
    }
    return child;
  }) : null;

  const handleTriggerClick = () => {
    if (triggerDisabled) {
      return;
    }
    let nextPos = requestedPosition;
    if (!isOpen && dropdownRef.current && (requestedPosition === 'top' || requestedPosition === 'bottom')) {
      const rect = dropdownRef.current.getBoundingClientRect();
      const below = window.innerHeight - rect.bottom;
      const above = rect.top;
      // Типичное меню — до ~340px: не помещается в нужную сторону, а в противоположной места больше — разворачиваем.
      const shouldFlip = requestedPosition === 'bottom' ? below < DROPDOWN_ROOM_PX && above > below : above < DROPDOWN_ROOM_PX && below > above;
      setFlipped(shouldFlip);
      if (shouldFlip) nextPos = requestedPosition === 'top' ? 'bottom' : 'top';
    }
    if (!isOpen && portal) {
      setPortalStyle(computePortalStyle(nextPos));
    }
    setOpen(!isOpen);
  };

  const menuContent = (
    <AnimatePresence>
      {isOpen && (!portal || portalStyle) && (
        <DropdownMenuPanel
          className={cn(
            portal ? 'fixed z-[10050]' : 'absolute z-50',
            direction === 'col' ? 'overflow-hidden' : 'overflow-visible',
            !portal && getPositionClasses(),
            getOriginClass(),
            'p-1',
            direction === 'col' ? 'flex-col rounded-3xl' : 'flex-row rounded-full',
            widthClasses,
            'glass-menu border border-zinc-600/30 shadow-2xl shadow-black/60 flex gap-1',
            menuClassName,
          )}
          responsive={responsive}
          style={portal ? (portalStyle ?? undefined) : undefined}
        >
          {direction === 'col' ? (
            <div className="relative z-10 flex flex-col gap-1 w-full">
              {wrappedChildren}
            </div>
          ) : (
            <>{wrappedChildren}</>
          )}
        </DropdownMenuPanel>
      )}
    </AnimatePresence>
  );

  return (
    <div
      className={cn(
        'relative',
        renderTrigger && !isCompactTrigger && (imgSrc ? 'w-auto h-auto' : 'w-14 h-14'),
        wrapperClassName,
      )}
      ref={dropdownRef}
      style={wrapperStyle}
    >
      {customTrigger}
      {renderTrigger && isCompactTrigger ? (
        <button
          type="button"
          onClick={handleTriggerClick}
          aria-label={triggerAriaLabel}
          aria-expanded={isOpen}
          disabled={triggerDisabled}
          className={cn(
            'flex justify-center items-center cursor-pointer rounded-3xl w-8 h-8 bg-zinc-800/0 hover:bg-zinc-700/80 duration-300 active:scale-95 text-zinc-400',
            triggerDisabled && 'cursor-not-allowed opacity-50',
            triggerClassName,
          )}
        >
          {triggerNode ?? (
            <Icon name={compactTriggerIcon} className="w-5 h-5 fill-white" />
          )}
        </button>
      ) : null}
      {renderTrigger && !isCompactTrigger ? (
        <NavItem
          icon={icon}
          imgSrc={imgSrc}
          badgeCount={badgeCount}
          onClick={handleTriggerClick}
          isActive={isActive}
          ariaLabel={triggerAriaLabel}
        />
      ) : null}
      {portal && typeof document !== 'undefined'
        ? createPortal(<div ref={portalContainerRef}>{menuContent}</div>, document.body)
        : menuContent}
    </div>
  );
};

type DropdownItemProps = {
  active?: boolean;
  children?: React.ReactNode;
  className?: string;
  href?: string;
  icon?: string;
  iconClassName?: string;
  iconNode?: React.ReactNode;
  onClick?: () => void;
  badgeCount?: number;
};

export const DropdownItem = ({
  href,
  active,
  icon,
  onClick,
  children,
  className,
  iconClassName,
  iconNode,
  badgeCount,
}: DropdownItemProps) => {
  const pathname = usePathname();
  // Подстраницы (/settings/security и т.п.) держат подсветку раздела — как у пилла-аватарки.
  const isActive = active ?? Boolean(href && (
    pathname === href || (href !== '/' && pathname?.startsWith(`${href}/`))
  ));
  const itemRef = useRef<HTMLDivElement | null>(null);

  // Эффект Liquid Glass активен эксклюзивно для режима "Полное"
  // Отзывчивые эффекты (магнит, блик, «желе») — настройка «Интерфейс → Анимации», не режим стекла.
  const responsive = useAppearanceMotion().menu;

  // Magnetic Jelly Physics (сверхмягкая физика, не выходящая за пределы контейнера)
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const rawScaleX = useMotionValue(1);
  const rawScaleY = useMotionValue(1);
  const mouseX = useMotionValue(-100);
  const mouseY = useMotionValue(-100);

  const springX = useSpring(rawX, { stiffness: 400, damping: 24 });
  const springY = useSpring(rawY, { stiffness: 400, damping: 24 });
  // Press animation (replaces whileTap — whileTap gets stuck on iOS Safari)
  const pressScaleX = useMotionValue(1);
  const pressScaleY = useMotionValue(1);
  const springPressScaleX = useSpring(pressScaleX, { stiffness: 500, damping: 30 });
  const springPressScaleY = useSpring(pressScaleY, { stiffness: 500, damping: 30 });

  const itemSheen = useMotionTemplate`radial-gradient(60px circle at ${mouseX}px ${mouseY}px, rgba(255, 255, 255, 0.12), transparent 70%)`;

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!responsive) return;
    const el = itemRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const relY = e.clientY - rect.top;
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const dx = relX - centerX;
    const dy = relY - centerY;

    mouseX.set(relX);
    mouseY.set(relY);

    // Микро-магнитное смещение: строго ограничено не более +/- 2px по X и +/- 1.5px по Y
    rawX.set(Math.max(-2, Math.min(2, dx * 0.05)));
    rawY.set(Math.max(-1.5, Math.min(1.5, dy * 0.05)));

    // Нежная упругость: не более 0.6% растяжения
    const distNorm = Math.min(1, Math.hypot(dx, dy) / Math.max(centerX, centerY));
    rawScaleX.set(1 + distNorm * 0.006);
    rawScaleY.set(1 - distNorm * 0.004);
  };

  const handleMouseLeave = () => {
    if (!responsive) return;
    rawX.set(0);
    rawY.set(0);
    rawScaleX.set(1);
    rawScaleY.set(1);
    mouseX.set(-100);
    mouseY.set(-100);
  };

  const handlePressStart = () => {
    if (!responsive) return;
    pressScaleX.set(1.01);
    pressScaleY.set(0.97);
  };

  const handlePressEnd = () => {
    if (!responsive) return;
    pressScaleX.set(1);
    pressScaleY.set(1);
  };

  const itemClassName = cn(
    'relative overflow-hidden w-full text-left font-medium hover:shadow cursor-pointer rounded-3xl p-2 text-white flex items-center gap-2 border duration-150',
    isActive ? 'bg-zinc-700/80 border-zinc-600/30' : 'bg-zinc-700/0 hover:bg-zinc-700/80 border-transparent hover:border-zinc-500/20 active:scale-95',
    className,
  );

  const hasCustomFill = iconClassName && /\bfill-/.test(iconClassName);

  const content = (
    <>
      {/* Specular sheen inside item (только в режиме "Полное") */}
      {responsive && (
        <m.div
          className="pointer-events-none absolute inset-0 z-0 rounded-3xl opacity-75"
          style={{ background: itemSheen }}
        />
      )}
      <div className="relative inline-flex items-center shrink-0 z-10">
        {iconNode ?? (
          <Icon name={icon ?? ''} className={cn('inline w-6 h-6', !hasCustomFill && 'fill-white', iconClassName)} />
        )}
      </div>
      <span className="flex-grow truncate z-10">{children}</span>
      {Boolean(badgeCount && badgeCount > 0) && (
        <span key={`dd-badge-${badgeCount}`} className="px-1.5 py-0.5 text-[10px] font-bold bg-rose-500 text-white rounded-full shrink-0 z-10 animate-badge-pop">
          {badgeCount! > 99 ? '99+' : badgeCount}
        </span>
      )}
    </>
  );

  if (href) {
    return (
      <m.div
        ref={itemRef}
        onMouseMove={responsive ? handleMouseMove : undefined}
        onMouseLeave={responsive ? handleMouseLeave : undefined}
        onTouchEnd={responsive ? handleMouseLeave : undefined}
        onTouchCancel={responsive ? handleMouseLeave : undefined}
        onPointerDown={responsive ? handlePressStart : undefined}
        onPointerUp={responsive ? handlePressEnd : undefined}
        onPointerCancel={responsive ? handlePressEnd : undefined}
        onPointerLeave={responsive ? handlePressEnd : undefined}
        style={
          responsive
            ? {
              x: springX,
              y: springY,
              scaleX: springPressScaleX,
              scaleY: springPressScaleY,
            }
            : undefined
        }
        className="w-full"
      >
        <Link href={href} aria-current={active === true ? (pathname === href ? 'page' : 'location') : undefined} className={itemClassName} onClick={onClick}>
          {content}
        </Link>
      </m.div>
    );
  }

  return (
    <m.div
      ref={itemRef}
      onMouseMove={responsive ? handleMouseMove : undefined}
      onMouseLeave={responsive ? handleMouseLeave : undefined}
      onTouchEnd={responsive ? handleMouseLeave : undefined}
      onTouchCancel={responsive ? handleMouseLeave : undefined}
      onPointerDown={responsive ? handlePressStart : undefined}
      onPointerUp={responsive ? handlePressEnd : undefined}
      onPointerCancel={responsive ? handlePressEnd : undefined}
      onPointerLeave={responsive ? handlePressEnd : undefined}
      style={
        responsive
          ? {
            x: springX,
            y: springY,
            scaleX: springPressScaleX,
            scaleY: springPressScaleY,
          }
          : undefined
      }
      className="w-full"
    >
      <button type="button" onClick={onClick} className={itemClassName}>
        {content}
      </button>
    </m.div>
  );
};

const MotionNavItem = ({ children, isVisible, id }: { children: React.ReactNode, isVisible: boolean | undefined | null | "", id: string }) => {
  const motionReady = useMotionReady();
  // Пока domMax загружается асинхронно, AnimatePresence mode="popLayout" при смене isVisible
  // (например, isAuthenticated false → true при гидратации) может оставить выходящий элемент в DOM без exit-анимации.
  if (!motionReady) {
    return isVisible ? <div key={id}>{children}</div> : null;
  }
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      {isVisible ? (
        <m.div
          layout
          key={id}
          initial={{ opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.5 }}
          transition={{ duration: 0.25, ease: "easeInOut" }}
        >
          {children}
        </m.div>
      ) : null}
    </AnimatePresence>
  );
};

export default function Navigation() {
  const { user, isAuthenticated, logout, lang } = useAuth();
  const pathname = usePathname();

  const isPulseContext = pathname === '/pulse' || pathname?.startsWith('/pulse/');
  const isCinemaContext = pathname === '/cinema' || pathname?.startsWith('/cinema/');
  const isWalletContext = pathname === '/wallet' || pathname?.startsWith('/wallet/');
  const isMiniAppContext = isPulseContext || isCinemaContext || isWalletContext;
  const isCinemaWatchContext = pathname?.startsWith('/cinema/watch');

  // Отзывчивые эффекты (магнит, блик, «желе») — настройка «Интерфейс → Анимации», не режим стекла.
  const responsive = useAppearanceMotion().nav;

  // Desktop dock tracking
  const desktopDockRef = useRef<HTMLElement>(null);
  const desktopMouseX = useMotionValue(-200);
  const desktopMouseY = useMotionValue(-200);
  const desktopSheen = useMotionTemplate`radial-gradient(130px circle at ${desktopMouseX}px ${desktopMouseY}px, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0.01) 50%, transparent 80%)`;

  const handleDesktopMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (!responsive || !desktopDockRef.current) return;
    const rect = desktopDockRef.current.getBoundingClientRect();
    desktopMouseX.set(e.clientX - rect.left);
    desktopMouseY.set(e.clientY - rect.top);
  };

  const handleDesktopMouseLeave = () => {
    if (!responsive) return;
    desktopMouseX.set(-200);
    desktopMouseY.set(-200);
  };

  // Mobile pill tracking
  const mobilePillRef = useRef<HTMLDivElement>(null);
  const mobileMouseX = useMotionValue(-200);
  const mobileMouseY = useMotionValue(-200);
  const mobileSheen = useMotionTemplate`radial-gradient(120px circle at ${mobileMouseX}px ${mobileMouseY}px, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0.01) 50%, transparent 80%)`;

  const handleMobileMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!responsive || !mobilePillRef.current) return;
    const rect = mobilePillRef.current.getBoundingClientRect();
    mobileMouseX.set(e.clientX - rect.left);
    mobileMouseY.set(e.clientY - rect.top);
  };

  const handleMobileMouseLeave = () => {
    if (!responsive) return;
    mobileMouseX.set(-200);
    mobileMouseY.set(-200);
  };

  // Mobile right pill tracking
  const mobileRightPillRef = useRef<HTMLDivElement>(null);
  const mobileRightMouseX = useMotionValue(-200);
  const mobileRightMouseY = useMotionValue(-200);
  const mobileRightSheen = useMotionTemplate`radial-gradient(120px circle at ${mobileRightMouseX}px ${mobileRightMouseY}px, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0.01) 50%, transparent 80%)`;

  const handleMobileRightMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!responsive || !mobileRightPillRef.current) return;
    const rect = mobileRightPillRef.current.getBoundingClientRect();
    mobileRightMouseX.set(e.clientX - rect.left);
    mobileRightMouseY.set(e.clientY - rect.top);
  };

  const handleMobileRightMouseLeave = () => {
    if (!responsive) return;
    mobileRightMouseX.set(-200);
    mobileRightMouseY.set(-200);
  };

  // Мессенджер на ПК: вертикальный плеер сразу под пилюлей навигации — следим за её нижним краем.
  const isMessagesContext = pathname?.startsWith('/messages') ?? false;
  const [railTop, setRailTop] = useState(0);
  useEffect(() => {
    const el = desktopDockRef.current;
    if (!el) return;
    const update = () => setRailTop(el.getBoundingClientRect().bottom + 12);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    window.addEventListener('resize', update);
    return () => { observer.disconnect(); window.removeEventListener('resize', update); };
  }, []);

  // Телефон: свободное место между пилюлями — туда встаёт мини-плеер (lib/nav-dock.ts).
  // Пилюли меняют ширину анимацией (layout framer) — после смены раздела следим за ними кадр за кадром.
  useEffect(() => {
    const left = mobilePillRef.current;
    const right = mobileRightPillRef.current;
    if (!left || !right) return;
    const MIN_WIDTH = 170;
    const GUTTER = 6;
    const measure = () => {
      if (window.innerWidth >= 1024) return setNavDock(null);
      const l = left.getBoundingClientRect();
      const r = right.getBoundingClientRect();
      const width = r.left - l.right - GUTTER * 2;
      if (width < MIN_WIDTH || l.height === 0) return setNavDock(null);
      // Пока панели скрыты сдвигом transform: translateY(...), l.bottom содержит сдвинутую Y-координату —
      // горизонтально док уже проверен выше, а сохранённый bottom не портим.
      if (document.documentElement.hasAttribute('data-bars-hidden')) return;
      setNavDock({ left: l.right + GUTTER, width, bottom: window.innerHeight - l.bottom, height: l.height });
    };
    // Покадрово ~0,7 с: после смены раздела и после поворота (iOS шлёт resize раньше, чем лэйаут устоится,
    // а пилюли ещё доезжают своей анимацией) — иначе плеер «залипал» на старых координатах.
    let frame = 0;
    let until = 0;
    const follow = () => {
      measure();
      if (performance.now() < until) frame = requestAnimationFrame(follow);
      else frame = 0;
    };
    const startFollow = () => {
      if (window.innerWidth >= 1024) {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        setNavDock(null);
        return;
      }
      until = performance.now() + 700;
      if (!frame) frame = requestAnimationFrame(follow);
    };
    measure();
    startFollow();
    const observer = new ResizeObserver(measure);
    observer.observe(left);
    observer.observe(right);
    window.addEventListener('resize', startFollow);
    window.addEventListener('orientationchange', startFollow);
    window.visualViewport?.addEventListener('resize', startFollow);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', startFollow);
      window.removeEventListener('orientationchange', startFollow);
      window.visualViewport?.removeEventListener('resize', startFollow);
    };
  }, [pathname, isAuthenticated]);
  useEffect(() => () => setNavDock(null), []);

  const [unreadMessages, setUnreadMessages] = useState<number>(0);
  const [unreadNotifications, setUnreadNotifications] = useState<number>(0);
  const [seenNotificationsCount, setSeenNotificationsCount] = useState<number>(0);
  const avatarNotificationsBadge = unreadNotifications > seenNotificationsCount ? unreadNotifications : 0;
  const handleUserMenuOpenChange = (open: boolean) => {
    if (open) setSeenNotificationsCount(unreadNotifications);
  };

  /** Старый сервер может вернуть список вместо одного счётчика. */
  interface DialogsUnreadPayload {
    unread_count?: number;
    dialogs?: Array<{ unread_count?: number | string | null }>;
  }

  useEffect(() => {
    if (!isAuthenticated || !user) return;

    const fetchUnreadCounts = async () => {
      try {
        const [resMsgs, resNotifs] = await Promise.all([
          AncialAPI.getDialogUnreadResponse<DialogsUnreadPayload>().catch(() => null),
          AncialAPI.getNotificationUnreadResponse<{ unread_count?: number }>().catch(() => null),
        ]);

        if (resMsgs?.success) {
          const rawData = resMsgs.data ?? resMsgs;
          const count = typeof rawData?.unread_count === 'number'
            ? rawData.unread_count
            : Array.isArray(rawData?.dialogs)
              ? rawData.dialogs.reduce((acc: number, d) => acc + Number(d.unread_count ?? 0), 0)
              : 0;
          setUnreadMessages(count);
        }

        if (resNotifs?.success) {
          setUnreadNotifications(resNotifs.data?.unread_count ?? 0);
        }
      } catch { }
    };

    void fetchUnreadCounts();

    const handleCustomUnread = (e: Event) => {
      const detail = (e as CustomEvent<{ type?: string; count?: number; delta?: number }>).detail;
      if (detail?.type === 'messages_set') {
        setUnreadMessages(Math.max(0, detail.count ?? 0));
      } else if (detail?.type === 'messages') {
        setUnreadMessages((prev) => Math.max(0, prev + (detail.delta ?? 1)));
      } else if (detail?.type === 'notifications') {
        setUnreadNotifications((prev) => Math.max(0, prev + (detail.delta ?? 1)));
      } else if (detail?.type === 'clear_notifications') {
        setUnreadNotifications(0);
        setSeenNotificationsCount(0);
      } else if (detail?.type === 'clear_messages') {
        setUnreadMessages(0);
      }
    };

    window.addEventListener('ancial:unread_update', handleCustomUnread);
    return () => window.removeEventListener('ancial:unread_update', handleCustomUnread);
  }, [isAuthenticated, user]);

  if (pathname === '/pulse/tv') return null;

  return (
    <>
      {!isCinemaContext && (
        <m.nav
          ref={desktopDockRef}
          onMouseMove={responsive ? handleDesktopMouseMove : undefined}
          onMouseLeave={responsive ? handleDesktopMouseLeave : undefined}
          onTouchEnd={responsive ? handleDesktopMouseLeave : undefined}
          onTouchCancel={responsive ? handleDesktopMouseLeave : undefined}
          layoutRoot
          layout
          data-app-nav="desktop"
          className={cn(
            'hidden lg:flex flex-col p-1 fixed gap-1 top-3 left-3 rounded-full border z-[50]',
            'border-zinc-600/30'
          )}
        >
          {/* Стекло — слоем под содержимым: у пилюли overflow-visible и движущиеся дети. */}
          <div className="glass-nav rounded-full absolute w-full h-full top-0 left-0 z-[-1]"></div>
          {responsive && (
            <m.div
              className="pointer-events-none absolute inset-0 z-0 rounded-full opacity-80"
              style={{ background: desktopSheen }}
            />
          )}

          <MotionNavItem id="desktop-home" isVisible={true}>
            <NavItem href="/" icon="IC-home" ariaLabel={lang?.home || 'Главная'} />
          </MotionNavItem>

          <MotionNavItem id="desktop-feed" isVisible={true}>
            <NavItem href="/feed" icon="IC-feed" ariaLabel={lang?.feed || 'Лента'} />
          </MotionNavItem>

          <MotionNavItem id="desktop-messages" isVisible={isAuthenticated && user ? true : false}>
            <NavItem href="/messages" icon="IC-chats" badgeCount={unreadMessages} ariaLabel={lang?.messages || 'Сообщения'} />
          </MotionNavItem>

          <MotionNavItem id="desktop-friends" isVisible={isAuthenticated && user ? true : false}>
            <NavItem href="/friends" icon="IC-friends" ariaLabel={lang?.friends || 'Друзья'} />
          </MotionNavItem>

          <MotionNavItem id="desktop-groups" isVisible={isAuthenticated && user ? true : false}>
            <NavItem href="/groups" icon="IC-groups" ariaLabel={lang?.groups || 'Сообщества'} />
          </MotionNavItem>

          <MotionNavItem id="desktop-compass" isVisible={isAuthenticated && user ? true : false}>
            <Dropdown icon="IC-compass" triggerAriaLabel={lang?.services || 'Сервисы'} position="right" activePaths={['/pulse', '/wallet', '/apps', '/games']}>
              <DropdownItem href="/pulse" icon="IC-music">
                Pulse
              </DropdownItem>
              <DropdownItem href="/wallet" icon="IC-wallet">
                Wallet
              </DropdownItem>
              <DropdownItem href="/apps" icon="IC-games">
                ZYNT
              </DropdownItem>
            </Dropdown>
          </MotionNavItem>

          <MotionNavItem id="desktop-user" isVisible={isAuthenticated && user ? true : false}>
            <Dropdown imgSrc={user?.img} triggerAriaLabel={lang?.myaccount || 'Аккаунт'} badgeCount={avatarNotificationsBadge} onOpenChange={handleUserMenuOpenChange} position="right" activePaths={[`/@${user?.username}`, '/settings', '/notifications']}>
              <DropdownItem href={`/@${user?.username}`} icon="IC-user">
                {lang?.myaccount}
              </DropdownItem>
              <DropdownItem href="/notifications" icon="IC-notification" badgeCount={unreadNotifications}>
                {lang?.notif}
              </DropdownItem>
              <DropdownItem href="/settings" icon="IC-settings">
                {lang?.settings}
              </DropdownItem>
              <DropdownItem onClick={logout} icon="IC-exit">
                {lang?.logout}
              </DropdownItem>
            </Dropdown>
          </MotionNavItem>

          <MotionNavItem id="desktop-games-unauth" isVisible={!isAuthenticated}>
            <NavItem href="/apps" icon="IC-games" ariaLabel="ZYNT" />
          </MotionNavItem>

          <MotionNavItem id="desktop-pulse-unauth" isVisible={!isAuthenticated}>
            <NavItem href="/pulse" icon="IC-music" ariaLabel="Pulse" />
          </MotionNavItem>

          <MotionNavItem id="desktop-login-unauth" isVisible={!isAuthenticated}>
            <NavItem href="/login" icon="IC-login" ariaLabel={lang?.login || 'Войти'} />
          </MotionNavItem>

          <MotionNavItem id="desktop-signup-unauth" isVisible={!isAuthenticated}>
            <NavItem href="/signup" icon="IC-signup" ariaLabel={lang?.signup || 'Регистрация'} />
          </MotionNavItem>

          <MotionNavItem id="desktop-settings-unauth" isVisible={!isAuthenticated}>
            <NavItem href="/settings" icon="IC-settings" ariaLabel={lang?.settings || 'Настройки'} />
          </MotionNavItem>
        </m.nav>
      )}
      {!isCinemaContext ? <PulsePlayerRail top={railTop} active={!usesPulseBottomPlayerOnDesktop(pathname)} /> : null}


      {/* Полоса навигации пропускает касания: в промежутке между пилюлями стоит мини-плеер. Пилюли — кликабельны. */}
      {!isCinemaWatchContext && (
        <nav data-app-nav="mobile" className="lg:hidden pointer-events-none fixed bottom-0 left-0 w-full flex items-center p-1 z-[1600] [&>*]:pointer-events-auto">
          <m.div
            ref={mobilePillRef}
            onMouseMove={responsive ? handleMobileMouseMove : undefined}
            onMouseLeave={responsive ? handleMobileMouseLeave : undefined}
            onTouchEnd={responsive ? handleMobileMouseLeave : undefined}
            onTouchCancel={responsive ? handleMobileMouseLeave : undefined}
            data-app-nav="mobile-pill"
            layoutRoot
            layout
            className={cn(
              'flex p-1 rounded-full border gap-1 relative overflow-visible',
              'border-zinc-600/30'
            )}
          >
            {/* Стекло — слоем под содержимым: у пилюли overflow-visible и движущиеся дети. */}
            <div className="glass-nav rounded-full absolute w-full h-full top-0 left-0 z-[-1]"></div>
            {responsive && (
              <m.div
                className="pointer-events-none absolute inset-0 z-0 rounded-full opacity-80"
                style={{ background: mobileSheen }}
              />
            )}
            {/* PULSE CONTEXT */}
            <MotionNavItem id="pulse" isVisible={isPulseContext}>
              <NavItem href="/pulse" icon="IC-home" isActive={pathname === '/pulse'} ariaLabel="Pulse" />
            </MotionNavItem>
            <MotionNavItem id="pulse-search" isVisible={isPulseContext}>
              <NavItem href="/pulse/search" icon="IC-search" ariaLabel={lang?.search || 'Поиск'} />
            </MotionNavItem>
            <MotionNavItem id="pulse-my" isVisible={isPulseContext && isAuthenticated && user ? true : false}>
              <NavItem href="/pulse/my" icon="IC-book" ariaLabel={lang?.library || 'Медиатека'} />
            </MotionNavItem>

            {/* CINEMA CONTEXT */}
            <MotionNavItem id="cinema-home" isVisible={isCinemaContext}>
              <NavItem href="/cinema" icon="IC-home" isActive={pathname === '/cinema'} ariaLabel="Cinema" />
            </MotionNavItem>
            <MotionNavItem id="cinema-search" isVisible={isCinemaContext}>
              <NavItem href="/cinema/search" icon="IC-search" ariaLabel={lang?.search || 'Поиск'} />
            </MotionNavItem>
            <MotionNavItem id="cinema-categories" isVisible={isCinemaContext}>
              <Dropdown
                icon="IC-more"
                triggerAriaLabel={lang?.categories || 'Категории'}
                position="top"
                align="start"
                direction="col"
                menuClassName="!w-44 shadow-2xl z-[1700]"
                activePaths={['/cinema/movies', '/cinema/series', '/cinema/anime']}
              >
                <DropdownItem href="/cinema/movies" icon="IC-movie">Фильмы</DropdownItem>
                <DropdownItem href="/cinema/series" icon="IC-series">Сериалы</DropdownItem>
                <DropdownItem href="/cinema/anime" icon="IC-anime">Аниме</DropdownItem>
              </Dropdown>
            </MotionNavItem>

            {/* WALLET CONTEXT */}
            <MotionNavItem id="wallet-home" isVisible={isWalletContext}>
              <NavItem href="/wallet" icon="IC-home" isActive={pathname === '/wallet' || pathname?.startsWith('/wallet/account/')} ariaLabel="Wallet" />
            </MotionNavItem>
            <MotionNavItem id="wallet-history" isVisible={isWalletContext}>
              <NavItem href="/wallet/history" icon="IC-clock" ariaLabel={lang?.history || 'История'} />
            </MotionNavItem>
            <MotionNavItem id="wallet-qr" isVisible={isWalletContext}>
              <NavItem href="/wallet/qr" icon="IC-qr-scanner" ariaLabel="QR" />
            </MotionNavItem>

            {/* STANDARD CONTEXT */}
            <MotionNavItem id="feed" isVisible={!isMiniAppContext}>
              <NavItem href="/feed" icon="IC-feed" ariaLabel={lang?.feed || 'Лента'} />
            </MotionNavItem>
            <MotionNavItem id="general-pulse" isVisible={!isMiniAppContext && !isAuthenticated}>
              <NavItem href="/pulse" icon="IC-music" ariaLabel="Pulse" />
            </MotionNavItem>
            <MotionNavItem id="messages" isVisible={!isMiniAppContext && isAuthenticated && user ? true : false}>
              <NavItem href="/messages" icon="IC-chats" badgeCount={unreadMessages} ariaLabel={lang?.messages || 'Сообщения'} />
            </MotionNavItem>
            <MotionNavItem id="friends" isVisible={!isMiniAppContext && isAuthenticated && user ? true : false}>
              <NavItem href="/friends" icon="IC-friends" ariaLabel={lang?.friends || 'Друзья'} />
            </MotionNavItem>
            <MotionNavItem id="groups" isVisible={!isMiniAppContext && isAuthenticated && user ? true : false}>
              <NavItem href="/groups" icon="IC-groups" ariaLabel={lang?.groups || 'Сообщества'} />
            </MotionNavItem>
          </m.div>
          <div className="flex-grow"></div>
          <m.div
            ref={mobileRightPillRef}
            onMouseMove={responsive ? handleMobileRightMouseMove : undefined}
            onMouseLeave={responsive ? handleMobileRightMouseLeave : undefined}
            onTouchEnd={responsive ? handleMobileRightMouseLeave : undefined}
            onTouchCancel={responsive ? handleMobileRightMouseLeave : undefined}
            data-app-nav="mobile-pill"
            layoutRoot
            layout
            className={cn(
              'flex p-1 relative rounded-full border gap-1',
              'border-zinc-600/30'
            )}
          >
            {/* Стекло — слоем под содержимым: у пилюли overflow-visible и движущиеся дети. */}
            <div className="glass-nav rounded-full absolute w-full h-full top-0 left-0 z-[-1]"></div>
            {responsive && (
              <m.div
                className="pointer-events-none absolute inset-0 z-0 rounded-full opacity-80"
                style={{ background: mobileRightSheen }}
              />
            )}

            <MotionNavItem id="mobile-login" isVisible={!isAuthenticated}>
              <NavItem href="/login" icon="IC-login" ariaLabel={lang?.login || 'Войти'} />
            </MotionNavItem>
            <MotionNavItem id="mobile-signup" isVisible={!isAuthenticated}>
              <NavItem href="/signup" icon="IC-signup" ariaLabel={lang?.signup || 'Регистрация'} />
            </MotionNavItem>

            <MotionNavItem id="mobile-user" isVisible={isAuthenticated && user ? true : false}>
              <Dropdown imgSrc={user?.img} triggerAriaLabel={lang?.myaccount || 'Аккаунт'} badgeCount={avatarNotificationsBadge} onOpenChange={handleUserMenuOpenChange} position="top" align="end" activePaths={[`/@${user?.username}`, '/settings', '/notifications']}>
                <DropdownItem href={`/@${user?.username}`} icon="IC-user">
                  {lang?.myaccount}
                </DropdownItem>
                <DropdownItem href="/notifications" icon="IC-notification" badgeCount={unreadNotifications}>
                  {lang?.notif}
                </DropdownItem>
                <DropdownItem href="/settings" icon="IC-settings">
                  {lang?.settings}
                </DropdownItem>
                <DropdownItem onClick={logout} icon="IC-exit">
                  {lang?.logout}
                </DropdownItem>
              </Dropdown>
            </MotionNavItem>

            <MotionNavItem id="mobile-compass" isVisible={true}>
              <Dropdown
                icon="IC-compass"
                triggerAriaLabel={lang?.services || 'Сервисы'}
                position="top"
                align="end"
                direction="row"
                menuClassName={cn(
                  "justify-center",
                  (isMiniAppContext && isAuthenticated && user) ? "flex-wrap !w-[15.5rem] !rounded-[2rem]" : "flex-nowrap !w-max !rounded-full"
                )}
                activePaths={isWalletContext ? ['/pulse', '/apps', '/games'] : isMiniAppContext ? ['/wallet', '/apps', '/games'] : ['/pulse', '/wallet', '/apps', '/games']}
              >
                {isMiniAppContext && <NavItem href="/feed" icon="IC-feed" ariaLabel={lang?.feed || 'Лента'} />}
                {isMiniAppContext && isAuthenticated && user && <NavItem href="/messages" icon="IC-chats" ariaLabel={lang?.messages || 'Сообщения'} />}
                {isMiniAppContext && isAuthenticated && user && <NavItem href="/friends" icon="IC-friends" ariaLabel={lang?.friends || 'Друзья'} />}
                {isMiniAppContext && isAuthenticated && user && <NavItem href="/groups" icon="IC-groups" ariaLabel={lang?.groups || 'Сообщества'} />}
                {!isPulseContext && isAuthenticated && user && <NavItem href="/pulse" icon="IC-music" ariaLabel="Pulse" />}
                {!isWalletContext && isAuthenticated && user && <NavItem href="/wallet" icon="IC-wallet" ariaLabel="Wallet" />}
                <NavItem href="/apps" icon="IC-games" ariaLabel="ZYNT" />
                {!isAuthenticated && <NavItem href="/settings" icon="IC-settings" ariaLabel={lang?.settings || 'Настройки'} />}
                <NavItem href="/" icon="IC-search" ariaLabel={lang?.search || 'Поиск'} />
              </Dropdown>
            </MotionNavItem>
          </m.div>
        </nav>
      )}
    </>
  );
}

