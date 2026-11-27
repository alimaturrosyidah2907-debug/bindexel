import React from 'react';
import type {AppIconVariant} from '../types/pixelbind';

interface BrandLogoProps {
  size?: number;
  variant?: AppIconVariant;
  primaryColor?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 36,
  variant = 'classic_blue',
  primaryColor,
}) => {
  if (variant === 'ocean_3d') {
    return (
      <div
        style={{width: size, height: size}}
        className="relative flex items-center justify-center rounded-xl overflow-hidden bg-blue-50 dark:bg-slate-800 border border-blue-200/70 dark:border-blue-800/60 shrink-0"
      >
        <img
          src="/assets/aistudio/image_a812dba3.png"
          alt="Bindexel Logo"
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  const palette =
    variant === 'midnight_navy'
      ? {
          cover: '#0F172A',
          border: '#3B82F6',
          ring: '#0EA5E9',
          cells: ['#1E3A8A', '#1D4ED8', '#2563EB', '#38BDF8', '#0284C7', '#60A5FA', '#3B82F6', '#1E40AF'],
        }
      : {
          cover: '#EFF6FF',
          border: primaryColor || '#2563EB',
          ring: primaryColor || '#1D4ED8',
          cells: [
            '#1E40AF',
            '#2563EB',
            '#3B82F6',
            '#93C5FD',
            '#0EA5E9',
            '#BFDBFE',
            '#60A5FA',
            '#1D4ED8',
          ],
        };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Bindexel Logo"
      className="shrink-0"
    >
      <rect
        x="20"
        y="10"
        width="96"
        height="108"
        rx="22"
        fill={palette.cover}
        stroke={palette.border}
        strokeWidth="6"
      />
      <rect x="8" y="28" width="22" height="12" rx="6" fill={palette.ring} />
      <rect x="8" y="58" width="22" height="12" rx="6" fill={palette.ring} />
      <rect x="8" y="88" width="22" height="12" rx="6" fill={palette.ring} />
      <rect x="42" y="34" width="18" height="18" rx="5" fill={palette.cells[0]} />
      <rect x="65" y="34" width="18" height="18" rx="5" fill={palette.cells[1]} />
      <path
        d="M97 29L100.5 39.5L111 43L100.5 46.5L97 57L93.5 46.5L83 43L93.5 39.5L97 29Z"
        fill="#FBBF24"
      />
      <rect x="42" y="57" width="18" height="18" rx="5" fill={palette.cells[2]} />
      <rect x="65" y="57" width="18" height="18" rx="5" fill={palette.cells[3]} />
      <rect x="88" y="57" width="18" height="18" rx="5" fill={palette.cells[4]} />
      <rect x="42" y="80" width="18" height="18" rx="5" fill={palette.cells[5]} />
      <rect x="65" y="80" width="18" height="18" rx="5" fill={palette.cells[6]} />
      <rect x="88" y="80" width="18" height="18" rx="5" fill={palette.cells[7]} />
    </svg>
  );
};
