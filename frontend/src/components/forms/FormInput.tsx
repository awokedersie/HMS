import React from 'react';

interface FormInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  required?: boolean;
  optional?: boolean;
  helperText?: string;
}

export const FormInput: React.FC<FormInputProps> = ({
  label,
  error,
  required,
  optional,
  helperText,
  className = '',
  ...props
}) => {
  return (
    <div className="space-y-1">
      {label && (
        <label className="flex items-center justify-between gap-2 text-xs font-medium text-foreground">
          <span>
            {label} {required && <span className="text-red-500 font-bold" aria-hidden="true">*</span>}
          </span>
          {required && (
            <span className="text-[10px] font-semibold uppercase tracking-wide text-red-600 dark:text-red-400">
              Required
            </span>
          )}
          {!required && optional && (
            <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">
              Optional
            </span>
          )}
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
