'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';

const reducedMotionQuery = '(prefers-reduced-motion: reduce)';

function pauseOnDetach(video: HTMLVideoElement | null) {
  if (video) return () => video.pause();
}

function WeatherVideo({ src }: { src: string }) {
  const [playing, setPlaying] = useState(false);

  return (
    <video
      ref={pauseOnDetach}
      src={src}
      autoPlay
      loop
      muted
      playsInline
      preload="none"
      onPlaying={() => setPlaying(true)}
      onError={() => setPlaying(false)}
      style={{ opacity: playing ? 1 : 0 }}
      className="absolute inset-0 h-full w-full object-cover"
    />
  );
}

/** The poster can paint before the decorative video allocates a decoder or makes a request. */
export function WeatherBackground({ posterUrl, videoUrl }: { posterUrl: string; videoUrl: string | null }) {
  const background = useRef<HTMLDivElement>(null);
  const [posterReady, setPosterReady] = useState(false);
  const [showVideo, setShowVideo] = useState(false);

  useEffect(() => {
    const element = background.current;
    if (!element || !posterReady || !videoUrl) return;

    const motion = window.matchMedia(reducedMotionQuery);
    let inView = !('IntersectionObserver' in window);
    let frame: number | null = null;
    const canPlay = () => inView && document.visibilityState === 'visible' && !motion.matches;
    const cancelFrame = () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      frame = null;
    };

    const update = () => {
      cancelFrame();
      if (!canPlay()) {
        setShowVideo(false);
        return;
      }

      // Let a visible, loaded poster paint before assigning any video source.
      frame = window.requestAnimationFrame(() => {
        frame = window.requestAnimationFrame(() => {
          frame = null;
          if (canPlay()) setShowVideo(true);
        });
      });
    };

    const observer = inView ? null : new IntersectionObserver(([entry]) => {
      inView = Boolean(entry?.isIntersecting && entry.intersectionRatio > 0);
      update();
    });
    observer?.observe(element);
    document.addEventListener('visibilitychange', update);
    motion.addEventListener('change', update);
    update();

    return () => {
      cancelFrame();
      observer?.disconnect();
      document.removeEventListener('visibilitychange', update);
      motion.removeEventListener('change', update);
    };
  }, [posterReady, videoUrl]);

  return (
    <div ref={background} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
      <Image
        src={posterUrl}
        alt=""
        fill
        unoptimized
        loading="eager"
        className="object-cover"
        onLoad={() => setPosterReady(true)}
        onError={() => setPosterReady(true)}
      />
      {showVideo && videoUrl ? <WeatherVideo src={videoUrl} /> : null}
    </div>
  );
}
