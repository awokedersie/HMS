import React from 'react';

interface FormInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  required?: boolean;
  helperText?: string;
}

export const FormInput: React.FC<FormInputProps> = ({
  label,
  error,
  required,
  helperText,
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
      <input
        className={`input text-sm ${error ? 'border-red-500 focus:ring-red-500' : ''} ${className}`}
        {...props}
      />
      {error && (
        <p className="text-[10px] text-red-500">{error}</p>
      )}
      {helperText && !error && (
        <p className="text-[10px] text-muted-foreground">{helperText}</p>
      )}
    </div>
  );
};
