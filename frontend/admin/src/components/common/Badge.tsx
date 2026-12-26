import React from 'react';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'forest' | 'olive' | 'sage' | 'cherry' | 'cream' | 'amber';
  size?: 'sm' | 'md';
  dot?: boolean;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'forest',
  size = 'md',
  dot = false,
  className = '',
}) => {
  const variantStyles = {
    forest: 'bg-forest-900 text-cream-50 border-forest-800',
    olive: 'bg-olive-600/15 text-olive-700 border-olive-600/30',
    sage: 'bg-sage-500/20 text-forest-900 border-sage-500/40',
    cherry: 'bg-cherry-500/15 text-cherry-700 border-cherry-500/30',
    cream: 'bg-cream-100 text-forest-900 border-warmbrown-500/20',
    amber: 'bg-amber-500/15 text-amber-800 border-amber-500/30',
  };

  const dotColor = {
    forest: 'bg-cream-100',
    olive: 'bg-olive-600',
    sage: 'bg-sage-600',
    cherry: 'bg-cherry-600',
    cream: 'bg-warmbrown-500',
    amber: 'bg-amber-600',
  };

  const sizeStyles = {
    sm: 'text-[10px] px-2 py-0.5 font-semibold tracking-wide',
    md: 'text-xs px-2.5 py-1 font-semibold',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${dotColor[variant]}`} />}
      {children}
    </span>
  );
};

export default Badge;

