import React from 'react';

interface Props {
  steps: string[];
  revealed?: number;
}

// Shows the first `revealed` steps when provided; otherwise shows all steps.
export function StepRail({ steps, revealed }: Props) {
  if (!steps || steps.length === 0) return null;
  const count = revealed === undefined ? steps.length : Math.max(0, Math.min(steps.length, revealed));
  if (count <= 0) return null;

  return (
    <div className="mt-4 bg-white rounded-xl shadow-sm border border-slate-200 p-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3 border-b border-slate-100 pb-2">
        Solution Steps
      </h3>
      <ol className="space-y-3">
        {steps.slice(0, count).map((s, i) => (
          <li key={i} className="flex items-start gap-3 group">
            <span className="inline-flex w-6 h-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white text-xs font-bold mt-0.5">
              {i + 1}
            </span>
            <span className="text-slate-700 leading-relaxed">{s}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
