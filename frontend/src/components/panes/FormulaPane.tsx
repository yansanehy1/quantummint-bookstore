import React, { useEffect, useState } from 'react';
import { Card } from '../ui/Card';
import 'katex/dist/katex.min.css';
import { BlockMath, InlineMath } from 'react-katex';

export type FormulaPaneType = 'inline' | 'block' | 'chemistry' | 'physics';

interface FormulaPaneProps {
  formula: string | null;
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
  type = 'block',
  isVisible,
  spoken,
  complexity,
  durationMs = 0,
  onHide,
}) => {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const visible = isVisible ?? Boolean(formula);
    setShow(visible && Boolean(formula));

    if (!visible || !formula || !durationMs || durationMs <= 0) return;

    const timer = window.setTimeout(() => {
      setShow(false);
      onHide?.();
    }, durationMs);

    return () => window.clearTimeout(timer);
  }, [formula, isVisible, durationMs, onHide]);

  if (!show || !formula) return null;

  const label =
    type === 'chemistry'
      ? 'Chemical Formula'
      : type === 'physics'
        ? 'Physics Equation'
        : 'Mathematical Expression';

  const renderBody = () => {
    if (type === 'chemistry') {
      return (
        <span className="font-mono text-2xl tracking-wide text-slate-900" aria-label={spoken || formula}>
          {formula}
        </span>
      );
    }
    try {
      if (type === 'inline') {
        return <InlineMath math={formula} />;
      }
      return <BlockMath math={formula} />;
    } catch {
      return <span className="font-mono text-lg text-slate-800">{formula}</span>;
    }
  };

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
            {renderBody()}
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
