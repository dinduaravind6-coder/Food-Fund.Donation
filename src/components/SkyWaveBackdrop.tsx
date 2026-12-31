interface SkyWaveBackdropProps {
  variant?: 'hero' | 'compact';
}

/**
 * Soft flowing sky-blue wave and corner leaf pattern matching the reference visual identity.
 */
export function SkyWaveBackdrop({ variant = 'hero' }: SkyWaveBackdropProps) {
  if (variant === 'compact') {
    return (
      <div className="pointer-events-none fixed inset-0 overflow-hidden -z-10" aria-hidden="true">
        <div className="absolute inset-0 bg-gradient-to-br from-[#F6FAFF] via-[#EFF6FF] to-[#E2F0FE]" />
        <svg
          className="absolute top-0 right-0 w-[460px] h-[220px] opacity-65"
          viewBox="0 0 460 220"
          fill="none"
          preserveAspectRatio="none"
        >
          <path d="M120 0H460V170C360 155 290 95 210 55C165 32 140 16 120 0Z" fill="#CFE7FF" />
          <path d="M225 0H460V115C385 100 325 58 265 25C250 16 237 8 225 0Z" fill="#7CC4FA" opacity="0.55" />
        </svg>
        <svg
          className="absolute bottom-0 left-0 w-full h-[140px] opacity-70"
          viewBox="0 0 1440 140"
          fill="none"
          preserveAspectRatio="none"
        >
          <path d="M0 78C190 22 390 128 640 94C890 60 1120 18 1440 72V140H0V78Z" fill="#CBE7FF" />
          <path d="M0 104C240 62 490 132 780 96C1060 62 1250 48 1440 86V140H0V104Z" fill="#7CC4FA" opacity="0.45" />
        </svg>
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Top-right sweeping sky wave */}
      <svg
        className="absolute -top-6 -right-4 w-[520px] sm:w-[680px] h-[280px] opacity-85"
        viewBox="0 0 680 280"
        fill="none"
        preserveAspectRatio="none"
      >
        <path
          d="M110 0H680V220C575 205 510 140 420 105C335 72 220 65 110 0Z"
          fill="#D4ECFF"
        />
        <path
          d="M280 0H680V165C595 148 530 100 455 72C390 48 330 35 280 0Z"
          fill="#7CC4FA"
          opacity="0.55"
        />
        <path
          d="M445 0H680V98C620 82 560 54 510 28C485 15 464 6 445 0Z"
          fill="#38A1F8"
          opacity="0.35"
        />
      </svg>

      {/* Subtle left sky tint wave */}
      <svg
        className="absolute bottom-0 left-0 w-full h-[180px] sm:h-[220px]"
        viewBox="0 0 1440 220"
        fill="none"
        preserveAspectRatio="none"
      >
        <path
          d="M0 95C165 25 320 155 560 120C820 82 1045 20 1255 68C1345 88 1400 72 1440 50V220H0V95Z"
          fill="#CBE6FF"
          opacity="0.85"
        />
        <path
          d="M0 128C210 68 410 185 690 135C950 88 1190 58 1440 108V220H0V128Z"
          fill="#63B8FA"
          opacity="0.52"
        />
        <path
          d="M0 162C240 118 475 205 760 162C1040 120 1245 104 1440 142V220H0V162Z"
          fill="#2691F4"
          opacity="0.45"
        />
      </svg>

      {/* Bottom-right delicate translucent sky leaves */}
      <svg
        className="hidden sm:block absolute bottom-2 right-4 w-32 h-28 opacity-75"
        viewBox="0 0 128 112"
        fill="none"
      >
        <path
          d="M84 112C76 76 88 38 118 14C122 54 106 86 84 112Z"
          fill="#60B3FA"
          opacity="0.6"
        />
        <path
          d="M82 112C54 88 36 62 32 32C62 42 78 68 82 112Z"
          fill="#2691F4"
          opacity="0.48"
        />
        <path
          d="M82 112C84 78 96 46 118 16"
          stroke="#FFFFFF"
          strokeWidth="1.5"
          strokeOpacity="0.45"
        />
      </svg>
    </div>
  );
}
