import { useEffect, useState } from 'react';
import { Utensils } from 'lucide-react';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function SafeImage({ src, alt, className = '', fallbackLabel }: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        className={`bg-gradient-to-br from-[#ECF4FF] to-[#DDF0FF] flex flex-col items-center justify-center gap-2 text-[#0B2545] p-4 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Utensils className="w-8 h-8 opacity-80" aria-hidden="true" />
        {fallbackLabel && (
          <span className="text-xs font-medium text-center text-[#0B2545] line-clamp-2">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
