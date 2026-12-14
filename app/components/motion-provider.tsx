'use client';

import { createContext, useContext, useState } from 'react';
import { LazyMotion } from 'framer-motion';

const MotionReadyContext = createContext(false);

export function useMotionReady(): boolean {
  return useContext(MotionReadyContext);
}

let featuresLoaded = false;

/** Асинхронно подгружает движок framer-motion (domMax), не блокируя начальный бандл и гидратацию. */
export default function MotionProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(featuresLoaded);

  const loadFeatures = () =>
    import('./motion-features').then((mod) => {
      featuresLoaded = true;
      setReady(true);
      return mod.default;
    });

  return (
    <MotionReadyContext.Provider value={ready}>
      <LazyMotion features={loadFeatures}>{children}</LazyMotion>
    </MotionReadyContext.Provider>
  );
}
