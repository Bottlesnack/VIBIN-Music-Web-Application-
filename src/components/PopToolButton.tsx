import React, { useState } from 'react';

export interface PopToolButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: React.ReactNode;
  neon?: 'cyan' | 'magenta' | 'lime' | 'violet';
  children?: React.ReactNode;
}

export const PopToolButton: React.FC<PopToolButtonProps> = ({
  icon,
  neon = 'cyan',
  className = '',
  onClick,
  children,
  type = 'button',
  ...rest
}) => {
  const [popped, setPopped] = useState(false);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    setPopped(false);
    requestAnimationFrame(() => {
      setPopped(true);
    });
    window.setTimeout(() => setPopped(false), 360);
    onClick?.(e);
  };

  return (
    <button
      type={type}
      data-neon={neon}
      onClick={handleClick}
      className={`tool-btn ${popped ? 'is-popped' : ''} ${className}`}
      {...rest}
    >
      <span className="tool-icon" aria-hidden="true">
        {icon}
      </span>
      {children}
    </button>
  );
};
