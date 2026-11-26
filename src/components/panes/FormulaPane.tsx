import React, { useEffect, useState } from 'react';
import { Card } from '../ui/Card';
import 'katex/dist/katex.min.css';
import { BlockMath, InlineMath } from 'react-katex';

export type FormulaPaneType = 'inline' | 'block' | 'chemistry' | 'physics';

interface FormulaPaneProps {
  formula?: string | null;
  latex?: string;
  inline?: boolean;
  type?: FormulaPaneType;
  isVisible?: boolean;
  spoken?: string | null;
  complexity?: number;
  /** Auto-hide after this many ms (visual sync duration). 0 = stay until cleared. */
  durationMs?: number;
  onHide?: () => void;
}

/**
 * Visual Sync Trigger target: shows rendered LaTeX / ChemML at the
 * exact narration moment when the TTS engine emits a formula cue.
 */
export const FormulaPane: React.FC<FormulaPaneProps> = ({
  formula,
  latex,
  inline = false,
  type = 'block',
  isVisible,
  spoken,
  complexity,
  durationMs = 0,
  onHide,
}) => {
  const activeFormula = formula ?? latex ?? '';
  const [show, setShow] = useState(false);

  useEffect(() => {
    const visible = isVisible ?? Boolean(activeFormula);
    setShow(visible && Boolean(activeFormula));

    if (!visible || !activeFormula || !durationMs || durationMs <= 0) return;

    const timer = window.setTimeout(() => {
      setShow(false);
      onHide?.();
    }, durationMs);

    return () => window.clearTimeout(timer);
  }, [activeFormula, isVisible, durationMs, onHide]);

  const renderBody = (expr: string) => {
    if (type === 'chemistry') {
      return (
        <span className="font-mono text-2xl tracking-wide text-slate-900" aria-label={spoken || expr}>
          {expr}
        </span>
      );
    }
    try {
      if (type === 'inline') {
        return <InlineMath math={expr} />;
      }
      return <BlockMath math={expr} />;
    } catch {
      return <span className="font-mono text-lg text-slate-800">{expr}</span>;
    }
  };

  if (inline || (latex !== undefined && formula === undefined)) {
    if (!activeFormula) {
      return (
        <div className="rounded-lg border border-dashed border-slate-200 bg-white/70 p-4 text-sm text-slate-400">
          Formula will appear when introduced.
        </div>
      );
    }
    return (
      <div className="rounded-xl border border-teal-200 bg-white p-4 text-lg shadow-sm" role="status" aria-live="polite">
        <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-teal-700">
          Synchronized Formula
        </div>
        <div className="flex justify-center overflow-x-auto py-2 text-slate-900">
          {renderBody(activeFormula)}
        </div>
        {spoken && (
          <p className="mt-1 text-center text-xs italic text-slate-500">“{spoken}”</p>
        )}
      </div>
    );
  }

  if (!show || !activeFormula) return null;

  const label =
    type === 'chemistry'
      ? 'Chemical Formula'
      : type === 'physics'
        ? 'Physics Equation'
        : 'Mathematical Expression';

  return (
    <div
      className="fixed bottom-32 right-8 z-40 w-80 transform transition-all duration-500 ease-in-out"
      role="status"
      aria-live="polite"
    >
      <Card className="p-6 bg-white/90 backdrop-blur-md border-2 border-teal-500 shadow-2xl animate-in slide-in-from-right-8">
        <div className="flex flex-col items-center gap-3">
          <span className="text-xs font-bold text-teal-700 uppercase tracking-wider">
            Detected {label}
          </span>
          <div className="text-2xl text-slate-900 py-3 w-full flex justify-center overflow-x-auto">
            {renderBody(activeFormula)}
          </div>
          {spoken && (
            <p className="text-xs text-slate-500 text-center italic leading-relaxed">
              “{spoken}”
            </p>
          )}
          {typeof complexity === 'number' && complexity > 0 && (
            <div className="w-full h-1 rounded-full bg-slate-100 overflow-hidden" title={`Complexity ${complexity.toFixed(1)}`}>
              <div
                className="h-full bg-teal-500 transition-all"
                style={{ width: `${Math.min(100, complexity * 10)}%` }}
              />
            </div>
          )}
        </div>
      </Card>
    </div>
  );
};

export default FormulaPane;
