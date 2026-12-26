import React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, helperText, className = '', id, ...props }, ref) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

    return (
      <div className="space-y-1.5 w-full text-left">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-semibold text-forest-900 uppercase tracking-wider"
          >
            {label}
          </label>
        )}
        <input
          id={inputId}
          ref={ref}
          className={`w-full px-3.5 py-2.5 rounded-xl bg-white border text-sm text-forest-900 placeholder:text-warmbrown-500/50 transition-colors focus:outline-none focus:ring-2 focus:ring-forest-900/20 ${
            error
              ? 'border-cherry-600 focus:border-cherry-600'
              : 'border-warmbrown-500/25 focus:border-forest-900'
          } ${className}`}
          {...props}
        />
        {error && <p className="text-[11px] font-medium text-cherry-600">{error}</p>}
        {!error && helperText && (
          <p className="text-[11px] text-warmbrown-500">{helperText}</p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';

export default Input;

