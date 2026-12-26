import React from 'react';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'forest' | 'sage' | 'olive' | 'cherry' | 'cream';
  size?: 'sm' | 'md';
  className?: string;
  dot?: boolean;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'sage',
  size = 'md',
  className = '',
  dot = false,
}) => {
  const sizeStyles = {
    sm: 'text-xs px-3 py-1 font-semibold',
    md: 'text-sm px-3.5 py-1.5 font-bold',
  };

  const variantStyles = {
    forest: 'bg-forest-900/10 text-forest-900 border border-forest-900/20',
    sage: 'bg-sage-500/15 text-forest-900 border border-sage-500/35',
    olive: 'bg-olive-600/15 text-olive-700 border border-olive-600/30',
    cherry: 'bg-cherry-600/15 text-cherry-700 border border-cherry-600/30',
    cream: 'bg-cream-200 text-forest-900 border border-warmbrown-500/20',
  };

  const dotColor = {
    forest: 'bg-forest-900',
    sage: 'bg-sage-600',
    olive: 'bg-olive-600',
    cherry: 'bg-cherry-600',
    cream: 'bg-warmbrown-500',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium rounded-full ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${dotColor[variant]}`} />}
      {children}
    </span>
  );
};

export default Badge;

