import React from 'react';

interface BrandHeaderProps {
  compact?: boolean;
  variant?: 'dark' | 'light';
  size?: 'default' | 'prominent';
}

export const BrandHeader: React.FC<BrandHeaderProps> = ({
  compact = false,
  variant = 'dark',
  size = 'default',
}) => {
  const isProminent = size === 'prominent';
  const iconPx = isProminent ? 25 : compact ? 21 : 24;
  const iconSizeClass = isProminent
    ? 'h-[25px] w-[25px]'
    : compact
      ? 'h-[21px] w-[21px]'
      : 'h-6 w-6';
  const textClasses = isProminent
    ? 'text-[19px] font-extrabold tracking-[0.04em] leading-none'
    : `font-bold tracking-[0.1em] ${compact ? 'text-[14px]' : 'text-[18px]'}`;

  return (
    <div
      className={`inline-flex shrink-0 items-center whitespace-nowrap select-none ${
        isProminent ? 'gap-2' : 'gap-2.5'
      }`}
    >
      <svg
        width={iconPx}
        height={iconPx}
        viewBox="0 0 200 200"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={`shrink-0 ${iconSizeClass}`}
      >
        <path
          d="M100 13C140 13 172 44.5 172 85C172 108 159.5 132.5 143.5 152.2Q140.5 155.2 137.8 152.2L132 145.6L102.3 184.4Q100 187.4 97.7 184.4L68 145.6L62.2 152.2Q59.5 155.2 56.5 152.2C40.5 132.5 28 108 28 85C28 44.5 60 13 100 13Z"
          fill="#E11920"
        />
        <path
          d="M92.2 58.5H107.8C113.4 58.5 115.6 61.6 116.8 67.5L123 103.5C123.8 108 121.6 110.5 117 112C106.5 115.2 93.5 115.2 83 112C78.4 110.5 76.2 108 77 103.5L83.2 67.5C84.4 61.6 86.6 58.5 92.2 58.5Z"
          fill="#FFFFFF"
        />
        <path
          d="M91.2 65.3H96.4Q97.8 65.3 97 67C93 74.8 89.2 85.5 85.4 97.2Q84.6 99.1 84 97C85.1 86.2 87.2 75.8 89.5 67.2Q90 65.3 91.2 65.3Z"
          fill="#E11920"
        />
      </svg>
      <span
        className={`font-[family-name:var(--font-display)] ${textClasses} ${
          variant === 'light' ? 'text-[#0F172A]' : 'text-white'
        }`}
      >
        RESQ
      </span>
    </div>
  );
};
