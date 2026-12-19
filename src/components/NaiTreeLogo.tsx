import React, { useEffect, useState } from 'react';

const CUSTOM_LOGO_KEY = 'nawasena_custom_tree_logo_v1';
export const DEFAULT_NAI_LOGO_URL =
  '/assets/aistudio/WhatsApp_Image_2026-12-14_at_10.51.34_47a66b8a.jpeg';

export function getCustomTreeLogo(): string | null {
  try {
    return localStorage.getItem(CUSTOM_LOGO_KEY);
  } catch {
    return null;
  }
}

export function saveCustomTreeLogo(dataUrl: string | null): void {
  try {
    if (dataUrl) {
      localStorage.setItem(CUSTOM_LOGO_KEY, dataUrl);
    } else {
      localStorage.removeItem(CUSTOM_LOGO_KEY);
    }
    window.dispatchEvent(new Event('nawasena-logo-updated'));
  } catch {
    // Abaikan jika penyimpanan penuh
  }
}

export function getNaiTreeLogoSvgString(height = 48): string {
  return `<img src="${DEFAULT_NAI_LOGO_URL}" alt="Logo NAI" style="height:${height}px;width:auto;object-fit:contain;background:#FFFFFF;border-radius:8px;display:block;" />`;
}

interface NaiTreeLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-7 w-auto',
  md: 'h-10 sm:h-11 w-auto',
  lg: 'h-14 w-auto',
  xl: 'h-16 sm:h-20 w-auto',
};

export const NaiTreeLogo: React.FC<NaiTreeLogoProps> = ({
  size = 'md',
  showText = false,
  className = '',
}) => {
  const [customLogo, setCustomLogo] = useState<string | null>(() =>
    getCustomTreeLogo()
  );

  useEffect(() => {
    const syncLogo = () => setCustomLogo(getCustomTreeLogo());
    window.addEventListener('nawasena-logo-updated', syncLogo);
    return () => window.removeEventListener('nawasena-logo-updated', syncLogo);
  }, []);

  const logoSrc = customLogo || DEFAULT_NAI_LOGO_URL;

  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <img
        src={logoSrc}
        alt="Logo NAI"
        className={`${SIZE_MAP[size]} shrink-0 rounded-lg bg-white object-contain p-0.5`}
      />
      {showText && (
        <div className="min-w-0 leading-tight">
          <div className="truncate text-sm font-extrabold tracking-tight text-[#2B5B0C] sm:text-base">
            Inventaris Aset NAI
          </div>
          <div className="truncate text-[11px] font-bold text-[#8A22A7]">
            Yayasan Nawasena Arsa Indonesia
          </div>
        </div>
      )}
    </div>
  );
};
