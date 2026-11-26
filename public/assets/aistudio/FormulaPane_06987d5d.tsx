import { useEffect, useRef } from 'react';

export function FormulaPane({ latex }: { latex: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !latex) return;

    let cancelled = false;
    let timer: number | undefined;
    let tries = 0;

    // Wait for MathJax to load, then typeset. Show raw LaTeX until then.
    const typeset = () => {
      if (cancelled) return;
      const mj = window.MathJax;
      if (!mj?.startup?.promise || !mj.typesetPromise) {
        if (tries++ < 100) timer = window.setTimeout(typeset, 200);
        return;
      }
      const typesetPromise = mj.typesetPromise.bind(mj);
      mj.startup.promise.then(() => {
        if (cancelled) return;
        mj.typesetClear?.([el]);
        el.textContent = `\\[${latex}\\]`;
        return typesetPromise([el]);
      });
    };

    el.textContent = `\\[${latex}\\]`;
    typeset();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [latex]);

  if (!latex) return <div className="text-gray-400">Formula will appear when introduced.</div>;
  return <div ref={ref} className="rounded bg-white p-4 text-lg shadow-sm" />;
}
