import { createElement } from 'react';
import graniMark from '../assets/brand/grani-mark.png';
import graniLogoHorizontal from '../assets/brand/grani-logo-horizontal.png';

interface BrandLogoProps {
  variant?: 'mark' | 'horizontal';
  alt?: string;
  className?: string;
}

export function BrandLogo({
  variant = 'mark',
  alt = 'Grani',
  className,
}: BrandLogoProps) {
  return createElement('img', {
    src: variant === 'horizontal' ? graniLogoHorizontal : graniMark,
    alt,
    className,
    decoding: 'async',
    draggable: false,
  });
}
