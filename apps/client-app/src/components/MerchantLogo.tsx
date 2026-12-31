import { useState } from 'react';

interface MerchantLogoProps {
  name: string;
  logoUrl?: string | null;
  className?: string;
}

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => Array.from(part)[0]?.toUpperCase() ?? '')
      .join('') || 'G'
  );
}

export function MerchantLogo({ name, logoUrl, className = '' }: MerchantLogoProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  return (
    <span className={`merchant-logo ${className}`}>
      {logoUrl && failedUrl !== logoUrl ? (
        <img
          src={logoUrl}
          alt=""
          loading="lazy"
          onError={() => setFailedUrl(logoUrl)}
        />
      ) : (
        <span aria-hidden="true">{getInitials(name)}</span>
      )}
    </span>
  );
}
