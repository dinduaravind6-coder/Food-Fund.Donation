import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import emblemImg from '../assets/images/food_fund_emblem_1798538375649.jpg';
import type { RoutePath } from '../types';

interface LandingPageProps {
  onNavigate: (route: RoutePath, param?: string) => void;
}

const INTRO_DURATION_MS = 2000;

const SPARKLES = [
  { top: '12%', left: '14%', size: 22, color: '#F59E0B', delay: 0.32 },
  { top: '26%', right: '8%', size: 20, color: '#0F62FE', delay: 0.44 },
  { top: '62%', left: '6%', size: 18, color: '#7027C8', delay: 0.56 },
  { top: '70%', right: '11%', size: 22, color: '#F42E79', delay: 0.66 },
  { top: '8%', right: '20%', size: 16, color: '#16A34A', delay: 0.76 },
  { top: '44%', left: '2%', size: 16, color: '#F59E0B', delay: 0.86 },
];

function SparkleStar({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 1.5L14.2 9.8L22.5 12L14.2 14.2L12 22.5L9.8 14.2L1.5 12L9.8 9.8L12 1.5Z"
        fill={color}
      />
    </svg>
  );
}

export function LandingPage({ onNavigate }: LandingPageProps) {
  const exitedRef = useRef(false);
  const fadeTimerRef = useRef<number | null>(null);
  const [fadingOut, setFadingOut] = useState(false);

  const enterApp = useCallback(() => {
    if (exitedRef.current) return;
    exitedRef.current = true;
    setFadingOut(true);
    fadeTimerRef.current = window.setTimeout(() => {
      onNavigate('dashboard');
    }, 220);
  }, [onNavigate]);

  useEffect(() => {
    const autoEnterTimer = window.setTimeout(() => {
      enterApp();
    }, INTRO_DURATION_MS);

    return () => {
      window.clearTimeout(autoEnterTimer);
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
      }
    };
  }, [enterApp]);

  return (
    <main
      onClick={enterApp}
      className={`fixed inset-0 z-50 bg-[#FFFFFF] flex flex-col items-center justify-center p-4 sm:p-6 overflow-hidden select-none cursor-pointer transition-opacity duration-200 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      aria-label="Food and Fund Donation opening animation"
    >
      {/* Subtle radial glow behind emblem */}
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0, scale: 0.7 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-none absolute w-[min(92vw,76svh,640px)] aspect-square rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(240, 247, 255, 0.92) 0%, rgba(255, 240, 246, 0.38) 42%, rgba(255, 255, 255, 0) 70%)',
        }}
      />

      {/* Responsive centered 1:1 stage — identical proportion and shine on mobile and desktop */}
      <div className="relative w-[min(90vw,74svh,540px)] aspect-square flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0, y: -42, scale: 0.78 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{
            type: 'spring',
            stiffness: 240,
            damping: 20,
            mass: 0.8,
          }}
          className="relative w-full h-full flex items-center justify-center"
        >
          <motion.div
            animate={{ y: [0, -5, 0] }}
            transition={{
              delay: 0.38,
              duration: 1.5,
              ease: 'easeInOut',
            }}
            className="relative w-full h-full overflow-hidden rounded-3xl"
          >
            <img
              src={emblemImg}
              alt="Application of Concept — Food and Fund Donation — Share Food • Support Lives"
              className="w-full h-full object-contain mix-blend-multiply pointer-events-none"
              draggable={false}
            />

            {/* Crisp diagonal shine sweep visible on both desktop and mobile */}
            <motion.div
              aria-hidden="true"
              initial={{ x: '-130%', opacity: 0 }}
              animate={{ x: '230%', opacity: [0, 0.95, 0.95, 0] }}
              transition={{
                delay: 0.32,
                duration: 0.88,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="pointer-events-none absolute -inset-y-8 left-0 w-[42%] -skew-x-20"
              style={{
                background:
                  'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,250,235,0.75) 38%, rgba(255,255,255,0.95) 50%, rgba(236,244,255,0.65) 62%, rgba(255,255,255,0) 100%)',
                mixBlendMode: 'screen',
              }}
            />

            {/* Second soft gleam pass for consistent sheen on desktop monitors */}
            <motion.div
              aria-hidden="true"
              initial={{ x: '-130%', opacity: 0 }}
              animate={{ x: '420%', opacity: [0, 0.75, 0] }}
              transition={{
                delay: 1.02,
                duration: 0.72,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="pointer-events-none absolute -inset-y-8 left-0 w-[26%] -skew-x-20"
              style={{
                background:
                  'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.9) 50%, rgba(255,255,255,0) 100%)',
              }}
            />
          </motion.div>
        </motion.div>

        {/* Twinkling sparkles around the emblem */}
        {SPARKLES.map((s, idx) => (
          <motion.div
            key={idx}
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0, rotate: -35 }}
            animate={{
              opacity: [0, 1, 0.9, 0],
              scale: [0, 1.2, 1, 0],
              rotate: [-35, 0, 18, 45],
            }}
            transition={{
              delay: s.delay,
              duration: 1.05,
              ease: 'easeInOut',
            }}
            style={{
              position: 'absolute',
              top: s.top,
              left: s.left,
              right: s.right,
              pointerEvents: 'none',
            }}
          >
            <SparkleStar size={s.size} color={s.color} />
          </motion.div>
        ))}
      </div>

      {/* Soft expanding ground shadow */}
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0, scaleX: 0.4 }}
        animate={{ opacity: 0.22, scaleX: 1 }}
        transition={{ delay: 0.12, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-none mt-1 h-2.5 w-[min(46vw,260px)] rounded-full blur-md"
        style={{
          background: 'radial-gradient(ellipse, #0B2545 0%, rgba(11,37,69,0) 75%)',
        }}
      />

      {/* Crisp progress bar synchronized to 2.0s intro */}
      <div
        className="mt-6 w-36 sm:w-44 h-1 rounded-full bg-[#E6EFFB] overflow-hidden"
        aria-hidden="true"
      >
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 1.95, ease: 'linear' }}
          className="h-full origin-left rounded-full"
          style={{
            background: 'linear-gradient(90deg, #7027C8 0%, #0F62FE 50%, #F42E79 100%)',
          }}
        />
      </div>
    </main>
  );
}
