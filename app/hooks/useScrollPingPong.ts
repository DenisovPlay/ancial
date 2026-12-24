'use client';

import { useEffect, useRef } from 'react';

import { observeVisibleElement } from '../lib/observe-visible-element';

interface UseScrollPingPongOptions {
  duration?: number;
}

export function useScrollPingPong(options: UseScrollPingPongOptions = {}) {
  const { duration = 15 } = options;
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const content = contentRef.current;
    if (!container || !content) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let animation: Animation | undefined;
    let distance = 0;
    let visible = false;

    const updatePlayback = () => {
      if (!animation) return;
      if (visible && !reducedMotion.matches) animation.play();
      else animation.pause();
    };

    const measure = () => {
      const nextDistance = Math.max(0, content.scrollWidth - container.clientWidth);
      if (nextDistance === distance) return;
      distance = nextDistance;
      const previousTime = animation?.currentTime ?? 0;
      animation?.cancel();
      animation = distance > 0
        ? content.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-distance}px)` }], {
          duration: duration * 1000,
          iterations: Infinity,
          direction: 'alternate',
        })
        : undefined;
      if (animation) animation.currentTime = previousTime;
      updatePlayback();
    };

    const resize = new ResizeObserver(measure);
    resize.observe(container);
    resize.observe(content);
    const stopObserving = observeVisibleElement(container, (nextVisible) => {
      visible = nextVisible;
      updatePlayback();
    });
    const onMotionChange = () => {
      if (reducedMotion.matches && animation) animation.currentTime = 0;
      updatePlayback();
    };
    reducedMotion.addEventListener('change', onMotionChange);
    measure();

    return () => {
      animation?.cancel();
      resize.disconnect();
      stopObserving();
      reducedMotion.removeEventListener('change', onMotionChange);
    };
  }, [duration]);

  return { containerRef, contentRef };
}
