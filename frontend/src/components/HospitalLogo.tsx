import React from 'react';

export type HospitalLogoSize = 'sm' | 'md' | 'base' | 'lg' | 'xl';

export interface HospitalLogoProps {
  size?: HospitalLogoSize;
  alt?: string;
  className?: string;
}

const SIZE_CLASSES: Record<HospitalLogoSize, string> = {
  sm: 'w-8 h-8 rounded-xl',
  md: 'w-9 h-9 rounded-xl',
  base: 'w-10 h-10 rounded-xl',
  lg: 'w-12 h-12 rounded-2xl',
  xl: 'w-14 h-14 rounded-2xl',
};

export const HOSPITAL_LOGO_SRC = '/images/hospital-emblem.jpg';

/**
 * Shared Alem Ketema Enat Hospital emblem rendered consistently across
 * public landing/footer layouts, authentication pages, and authenticated HMS navigation.
 */
const HospitalLogo: React.FC<HospitalLogoProps> = ({
  size = 'base',
  alt = 'Alem Ketema Enat Hospital Logo',
  className = '',
}) => {
  return (
    <div
      className={`${SIZE_CLASSES[size]} bg-white border border-primary/25 shadow-xs overflow-hidden flex items-center justify-center shrink-0 ${className}`.trim()}
    >
      <img
        src={HOSPITAL_LOGO_SRC}
        alt={alt}
        className="w-full h-full object-cover scale-125"
      />
    </div>
  );
};

export default HospitalLogo;
