import React, { useState } from 'react';

interface AvatarProps {
  src?: string;
  name: string;
  className?: string;
}

const PALETTE = [
  { bg: '#D9E2FF', text: '#004DB0' },
  { bg: '#DCFCE7', text: '#14532D' },
  { bg: '#FFDBCC', text: '#561F00' },
  { bg: '#FEF3C7', text: '#78350F' },
];

export const Avatar: React.FC<AvatarProps> = ({ src, name, className = 'w-12 h-12 rounded-full' }) => {
  const [failed, setFailed] = useState(false);

  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const colorIdx =
    name.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % PALETTE.length;
  const colors = PALETTE[colorIdx];

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={name}
        style={{ backgroundColor: colors.bg, color: colors.text }}
        className={`${className} flex items-center justify-center font-headline font-bold select-none shrink-0`}
      >
        {initials || 'CC'}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      onError={() => setFailed(true)}
      className={`${className} object-cover shrink-0`}
    />
  );
};
