import React, { useEffect, useRef } from 'react';

export const CosmicBackdrop: React.FC = () => {
  const nearStarsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    const handleScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        if (nearStarsRef.current) {
          const offset = Math.min(80, window.scrollY * 0.06);
          nearStarsRef.current.style.transform = `translate3d(0, ${-offset}px, 0)`;
        }
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="cosmic-backdrop" aria-hidden="true">
      <div className="cosmic-stars cosmic-stars-far" />
      <div ref={nearStarsRef} className="cosmic-stars" />
      <div className="cosmic-orbit-ring" />
      <div className="cosmic-orbit-ring cosmic-orbit-ring-inner" />
    </div>
  );
};
