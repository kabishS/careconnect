import React, { useState } from 'react';

const PALETTE = [
  { bg: '#D9E2FF', text: '#004DB0' },
  { bg: '#DCFCE7', text: '#14532D' },
  { bg: '#FFDBCC', text: '#561F00' },
  { bg: '#FEF3C7', text: '#78350F' },
];

export const Avatar = ({ src, name, size = 48, className = '', style = {} }) => {
  const [failed, setFailed] = useState(false);

  const initials = String(name || '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const colorIdx =
    String(name || '').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % PALETTE.length;
  const colors = PALETTE[colorIdx];

  const baseStyle = {
    width: `${size}px`,
    height: `${size}px`,
    minWidth: `${size}px`,
    borderRadius: '9999px',
    ...style,
  };

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={name}
        style={{
          ...baseStyle,
          backgroundColor: colors.bg,
          color: colors.text,
          fontSize: `${Math.max(14, Math.round(size * 0.36))}px`,
        }}
        className={`d-inline-flex align-items-center justify-content-center cc-font-headline fw-bold user-select-none flex-shrink-0 ${className}`}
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
      style={{ ...baseStyle, objectFit: 'cover' }}
      className={`flex-shrink-0 ${className}`}
    />
  );
};
