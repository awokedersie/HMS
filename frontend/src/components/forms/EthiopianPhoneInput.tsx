import React, { useEffect, useState } from 'react';

export interface CountryDialOption {
  iso: string;
  name: string;
  dialCode: string;
}

export const COUNTRY_DIAL_CODES: CountryDialOption[] = [
  { iso: 'ET', name: 'Ethiopia', dialCode: '+251' },
  { iso: 'KE', name: 'Kenya', dialCode: '+254' },
  { iso: 'DJ', name: 'Djibouti', dialCode: '+253' },
  { iso: 'SD', name: 'Sudan', dialCode: '+249' },
  { iso: 'SS', name: 'South Sudan', dialCode: '+211' },
  { iso: 'SO', name: 'Somalia', dialCode: '+252' },
  { iso: 'ER', name: 'Eritrea', dialCode: '+291' },
  { iso: 'UG', name: 'Uganda', dialCode: '+256' },
  { iso: 'TZ', name: 'Tanzania', dialCode: '+255' },
  { iso: 'AE', name: 'UAE', dialCode: '+971' },
  { iso: 'SA', name: 'Saudi Arabia', dialCode: '+966' },
  { iso: 'GB', name: 'United Kingdom', dialCode: '+44' },
  { iso: 'US', name: 'United States / Canada', dialCode: '+1' },
  { iso: 'DE', name: 'Germany', dialCode: '+49' },
  { iso: 'IN', name: 'India', dialCode: '+91' },
  { iso: 'CN', name: 'China', dialCode: '+86' },
];

// Match longest dial codes first (e.g. +251 before +25x or +1)
const SORTED_DIAL_CODES = [...COUNTRY_DIAL_CODES].sort(
  (a, b) => b.dialCode.length - a.dialCode.length
);

export function parsePhoneParts(raw?: string | null): { dialCode: string; local: string } {
  if (!raw) return { dialCode: '+251', local: '' };
  const compact = String(raw).trim().replace(/[\s()-]/g, '');
  if (!compact) return { dialCode: '+251', local: '' };

  if (compact.startsWith('+')) {
    const matched = SORTED_DIAL_CODES.find(c => compact.startsWith(c.dialCode));
    if (matched) {
      let local = compact.slice(matched.dialCode.length).replace(/\D/g, '');
      if (matched.dialCode === '+251') {
        if (local.startsWith('0')) local = local.slice(1);
        local = local.slice(0, 9);
      } else {
        local = local.slice(0, 15);
      }
      return { dialCode: matched.dialCode, local };
    }
  }

  let digits = compact.replace(/\D/g, '');
  if (digits.startsWith('251')) {
    digits = digits.slice(3);
  }
  if (digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return { dialCode: '+251', local: digits.slice(0, 9) };
}

export function normalizeLocalForDialCode(raw: string, dialCode: string): string {
  let digits = String(raw || '').replace(/\D/g, '');
  const numericCode = dialCode.replace('+', '');
  if (digits.startsWith(numericCode) && raw.trim().startsWith('+')) {
    digits = digits.slice(numericCode.length);
  } else if (dialCode === '+251' && digits.startsWith('251') && digits.length > 9) {
    digits = digits.slice(3);
  }
  if (digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return dialCode === '+251' ? digits.slice(0, 9) : digits.slice(0, 15);
}

export function validatePhoneWithCountry(raw?: string | null): string | null {
  if (!raw || !String(raw).trim()) return null;
  const { dialCode, local } = parsePhoneParts(raw);
  if (!local) return null;
  if (dialCode === '+251') {
    if (!/^9\d{8}$/.test(local)) {
      return 'Ethiopian phone number must start with 9 and have 9 digits after +251 (e.g., +251 911234567)';
    }
    return null;
  }
  if (!/^\d{7,15}$/.test(local)) {
    return `Phone number after ${dialCode} must be 7 to 15 digits`;
  }
  return null;
}

export function toEthLocal9(raw?: string | null): string {
  return parsePhoneParts(raw).local;
}

export function toFullEthPhone(raw?: string | null): string {
  if (!raw || !String(raw).trim()) return '';
  const { dialCode, local } = parsePhoneParts(raw);
  return local ? `${dialCode}${local}` : '';
}

export function isValidEthLocal9(raw?: string | null): boolean {
  return validatePhoneWithCountry(raw) === null && Boolean(parsePhoneParts(raw).local);
}

interface EthiopianPhoneInputProps {
  value: string;
  onChange: (fullPhone: string) => void;
  placeholder?: string;
  required?: boolean;
  error?: string;
  name?: string;
  id?: string;
  disabled?: boolean;
}

export const EthiopianPhoneInput: React.FC<EthiopianPhoneInputProps> = ({
  value,
  onChange,
  placeholder,
  required = false,
  error,
  name,
  id,
  disabled = false,
}) => {
  const parsed = parsePhoneParts(value);
  const [dialCode, setDialCode] = useState<string>(parsed.dialCode);

  useEffect(() => {
    if (value) {
      const next = parsePhoneParts(value);
      setDialCode(next.dialCode);
    } else if (!value) {
      // Keep user's selected dialCode if already chosen while empty, or default +251 on fresh open
    }
  }, [value]);

  const localValue = value ? parsed.local : '';
  const isEthiopia = dialCode === '+251';

  const handleCountryChange = (nextCode: string) => {
    setDialCode(nextCode);
    if (localValue) {
      const trimmed = nextCode === '+251' ? localValue.slice(0, 9) : localValue.slice(0, 15);
      onChange(`${nextCode}${trimmed}`);
    }
  };

  const handleDigitsChange = (inputVal: string) => {
    const localDigits = normalizeLocalForDialCode(inputVal, dialCode);
    onChange(localDigits ? `${dialCode}${localDigits}` : '');
  };

  return (
    <div
      className={`flex items-center w-full rounded-xl border bg-background overflow-hidden transition focus-within:ring-2 ${
        error
          ? 'border-red-500 focus-within:ring-red-500/25 focus-within:border-red-500'
          : 'border-input focus-within:ring-primary/25 focus-within:border-primary'
      } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
    >
      <select
        aria-label="Country dial code"
        disabled={disabled}
        value={dialCode}
        onChange={e => handleCountryChange(e.target.value)}
        className="px-2.5 py-2 text-xs sm:text-sm font-semibold text-foreground bg-muted/70 border-r border-border focus:outline-none cursor-pointer shrink-0"
      >
        {COUNTRY_DIAL_CODES.map(c => (
          <option key={`${c.iso}-${c.dialCode}`} value={c.dialCode}>
            {c.iso} {c.dialCode}
          </option>
        ))}
      </select>
      <input
        id={id}
        name={name}
        type="tel"
        inputMode="numeric"
        required={required}
        disabled={disabled}
        maxLength={isEthiopia ? 9 : 15}
        value={localValue}
        placeholder={placeholder || (isEthiopia ? '911234567' : 'Phone number')}
        onChange={e => handleDigitsChange(e.target.value)}
        className="w-full px-3 py-2 bg-transparent text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none font-mono"
      />
    </div>
  );
};

export default EthiopianPhoneInput;
