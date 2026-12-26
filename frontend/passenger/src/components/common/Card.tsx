import React from 'react';

export interface CardProps {
  id?: string;
  children: React.ReactNode;
  className?: string;
  variant?: 'default' | 'elevated' | 'forest' | 'bordered';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export const Card: React.FC<CardProps> = ({
  id,
  children,
  className = '',
  variant = 'default',
  padding = 'md',
}) => {
  const paddingStyles = {
    none: 'p-0',
    sm: 'p-4',
    md: 'p-6',
    lg: 'p-8',
  };

  const variantStyles = {
    default:
      'bg-cream-50/80 border border-warmbrown-500/15 shadow-soft rounded-2xl backdrop-blur-sm',
    elevated:
      'bg-white border border-warmbrown-500/10 shadow-elevated rounded-2xl',
    forest:
      'bg-forest-900 text-cream-100 border border-forest-800 shadow-elevated rounded-2xl',
    bordered:
      'bg-transparent border border-forest-900/20 rounded-2xl',
  };

  return (
    <div id={id} className={`${variantStyles[variant]} ${paddingStyles[padding]} ${className}`}>
      {children}
    </div>
  );
};

export default Card;
