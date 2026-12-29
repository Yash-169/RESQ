import React from 'react';
import { Loader2 } from 'lucide-react';

export interface ResqPageLoaderProps {
  label?: string;
  tone?: 'light' | 'dark';
  className?: string;
}

export const ResqPageLoader: React.FC<ResqPageLoaderProps> = ({
  label = 'Loading…',
  tone = 'light',
  className = '',
}) => {
  const isDark = tone === 'dark';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold backdrop-blur-md shadow-sm whitespace-nowrap ${
        isDark
          ? 'border-white/15 bg-[#0F172A]/85 text-white'
          : 'border-slate-200/85 bg-white/90 text-[#0F172A]'
      } ${className}`}
    >
      <Loader2
        className="h-3.5 w-3.5 shrink-0 animate-spin text-[#E11920] motion-reduce:animate-none"
        aria-hidden="true"
      />
      <span>{label}</span>
    </div>
  );
};

export default ResqPageLoader;
