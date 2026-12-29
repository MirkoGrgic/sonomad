import type { ComponentPropsWithRef, CSSProperties } from 'react';

interface ButtonProps extends ComponentPropsWithRef<'button'> {
  /** Background and text. They swap while the pointer is over the button. */
  face: string;
  ink: string;
}

export function Button({ face, ink, className = '', ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`swap-button ${className}`}
      style={{ '--face': face, '--ink': ink } as CSSProperties}
      {...props}
    />
  );
}
