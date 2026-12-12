import React from 'react';

interface FormSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  required?: boolean;
  helperText?: string;
  options: { value: string; label: string }[];
}

export const FormSelect: React.FC<FormSelectProps> = ({
  label,
  error,
  required,
  helperText,
  options,
  className = '',
  ...props
}) => {
  return (
    <div className="space-y-1">
      {label && (
        <label className="block text-xs font-medium text-foreground">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}
      <select
        className={`input text-sm ${error ? 'border-red-500 focus:ring-red-500' : ''} ${className}`}
        {...props}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <p className="text-[10px] text-red-500">{error}</p>
      )}
      {helperText && !error && (
        <p className="text-[10px] text-muted-foreground">{helperText}</p>
      )}
    </div>
  );
};
