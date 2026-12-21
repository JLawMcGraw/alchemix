import { useEffect, useRef, useState, type RefObject } from 'react';

/** True once the element has come close to the screen. Stays true afterwards. */
export function useNearViewport<T extends Element>(margin = '400px'): [RefObject<T>, boolean] {
  const ref = useRef<T>(null);
  const [isNear, setIsNear] = useState(false);

  useEffect(() => {
    if (isNear || !ref.current) return;
    if (typeof IntersectionObserver === 'undefined') {
      setIsNear(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && setIsNear(true),
      { rootMargin: margin }
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [isNear, margin]);

  return [ref, isNear];
}
