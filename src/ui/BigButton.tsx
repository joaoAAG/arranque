import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const styles: Record<Variant, string> = {
  primary: 'bg-accent text-accent-ink active:brightness-90',
  secondary: 'bg-surface-2 text-fg active:bg-line',
  ghost: 'bg-transparent text-fg border border-line active:bg-surface',
  danger: 'bg-danger text-white active:brightness-90',
};

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  children: ReactNode;
}

/** Large, sweaty-hands-friendly button (min 64px tall). */
export function BigButton({ variant = 'primary', className = '', children, ...rest }: Props) {
  return (
    <button
      type="button"
      className={`flex min-h-16 w-full items-center justify-center gap-2 rounded-2xl px-6 font-display text-2xl font-extrabold uppercase tracking-wide transition active:scale-[0.98] disabled:opacity-40 ${styles[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
