import React from 'react';

interface CareLogoProps {
  size?: number;
}

export const CareLogo: React.FC<CareLogoProps> = ({ size = 64 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-label="CareConnect Logo"
  >
    <path
      d="M32 54C32 54 10 40.2 10 23.8C10 16.7 15.6 11 22.6 11C26.7 11 30.3 13 32 16.1C33.7 13 37.3 11 41.4 11C48.4 11 54 16.7 54 23.8C54 40.2 32 54 32 54Z"
      fill="#004DB0"
    />
    <path
      d="M23 29V33M27.5 25V37M32 22V40M36.5 25V37M41 29V33"
      stroke="#FFFFFF"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
  </svg>
);
