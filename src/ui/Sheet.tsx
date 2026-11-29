import { useEffect, type ReactNode } from 'react';

interface Props {
  onClose: () => void;
  label: string;
  children: ReactNode;
}

/** Bottom sheet with backdrop; tap outside to close. */
export function Sheet({ onClose, label, children }: Props) {
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={label}>
      <button type="button" aria-label="Fechar" className="absolute inset-0 animate-[fade_200ms_ease-out] bg-black/70" onClick={onClose} />
      <div className="pb-safe relative max-h-[88vh] w-full max-w-xl animate-[slide-up_260ms_cubic-bezier(.2,.9,.3,1.1)] overflow-y-auto rounded-t-[2rem] bg-surface">
        <div className="sticky top-0 z-10 flex justify-center bg-surface pt-3 pb-2">
          <span className="h-1.5 w-12 rounded-full bg-line" />
        </div>
        <div className="px-5 pb-6">{children}</div>
      </div>
    </div>
  );
}
