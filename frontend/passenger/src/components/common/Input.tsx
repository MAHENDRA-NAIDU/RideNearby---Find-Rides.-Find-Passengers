import React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, helperText, leftIcon, rightIcon, className = '', id, ...props }, ref) => {
    const inputId = id || props.name || Math.random().toString(36).substring(2, 9);

    return (
      <div className="w-full space-y-1.5 text-left">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-sm font-bold text-forest-900 tracking-wide"
          >
            {label}
          </label>
        )}
        <div className="relative rounded-xl shadow-sm">
          {leftIcon && (
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-forest-900/60">
              {leftIcon}
            </div>
          )}
          <input
            id={inputId}
            ref={ref}
            className={`w-full rounded-xl bg-cream-50 border transition-colors text-base font-medium text-forest-900 placeholder:text-warmbrown-500/50 focus:outline-none focus:ring-2 focus:ring-forest-900 focus:border-forest-900 disabled:opacity-50 disabled:bg-cream-200/50 ${
              leftIcon ? 'pl-11' : 'pl-4'
            } ${rightIcon ? 'pr-11' : 'pr-4'} py-3 ${
              error
                ? 'border-cherry-600 focus:ring-cherry-600 focus:border-cherry-600'
                : 'border-warmbrown-500/30 hover:border-warmbrown-500/50'
            } ${className}`}
            {...props}
          />
          {rightIcon && (
            <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-forest-900/60">
              {rightIcon}
            </div>
          )}
        </div>
        {error ? (
          <p className="text-sm text-cherry-600 font-semibold">{error}</p>
        ) : helperText ? (
          <p className="text-sm text-warmbrown-500 font-medium">{helperText}</p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = 'Input';

export default Input;
