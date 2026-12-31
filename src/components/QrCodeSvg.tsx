import { useMemo } from 'react';
import { buildQrMatrix } from '../lib/format';

interface QrCodeSvgProps {
  value: string;
  size?: number;
  ariaLabel: string;
}

export function QrCodeSvg({ value, size = 168, ariaLabel }: QrCodeSvgProps) {
  const matrix = useMemo(() => buildQrMatrix(value), [value]);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 23 23"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={ariaLabel}
      className="block max-w-full h-auto"
    >
      <rect width="23" height="23" fill="#FFFFFF" />
      {matrix.map((row, y) =>
        row.map((dark, x) =>
          dark ? (
            <rect key={`${x}-${y}`} x={x + 1} y={y + 1} width="1" height="1" fill="#0B2545" />
          ) : null
        )
      )}
    </svg>
  );
}
