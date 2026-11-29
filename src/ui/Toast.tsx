import { useCallback, useEffect, useState } from 'react';

/** Tiny transient message above the bottom nav. */
export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 2800);
    return () => clearTimeout(t);
  }, [msg]);
  const show = useCallback((m: string) => setMsg(m), []);
  const node = msg ? (
    <div className="pointer-events-none fixed inset-x-0 bottom-28 z-50 flex justify-center px-5" role="status">
      <p className="animate-[slide-up_220ms_ease-out] rounded-2xl bg-fg px-5 py-3 text-center font-semibold text-bg shadow-2xl">
        {msg}
      </p>
    </div>
  ) : null;
  return { show, node };
}
