import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'olive' | 'danger' | 'ghost' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  icon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  icon,
  className = '',
  disabled,
  ...props
}) => {
  const baseStyles =
    'inline-flex items-center justify-center font-medium transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-forest-900 rounded-lg active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed disabled:pointer-events-none';

  const sizeStyles = {
    sm: 'px-4 py-2 text-sm gap-2 font-semibold',
    md: 'px-5 py-2.5 text-base gap-2.5 font-bold',
    lg: 'px-7 py-3.5 text-lg gap-3 font-bold',
  };

  const variantStyles = {
    primary:
      'bg-forest-900 hover:bg-forest-800 text-cream-100 shadow-sm hover:shadow',
    secondary:
      'bg-cream-200 hover:bg-cream-300 text-forest-900 border border-warmbrown-500/20',
    olive:
      'bg-olive-600 hover:bg-olive-700 text-cream-100 shadow-sm',
    danger:
      'bg-cherry-600 hover:bg-cherry-700 text-white shadow-sm',
    ghost:
      'bg-transparent hover:bg-forest-900/5 text-forest-900',
    outline:
      'bg-transparent border border-forest-900/30 hover:border-forest-900 text-forest-900',
  };

  return (
    <button
      className={`${baseStyles} ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <svg
          className="animate-spin h-4 w-4 text-current"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          />
        </svg>
      ) : (
        icon && <span className="shrink-0">{icon}</span>
      )}
      <span>{children}</span>
    </button>
  );
};

export default Button;

