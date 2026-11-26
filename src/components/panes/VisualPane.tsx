import React, { useEffect, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';

interface Props {
  src: string;
}

export function VisualPane({ src }: Props) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src) {
    return (
      <div className="w-full h-full min-h-[280px] flex flex-col items-center justify-center bg-slate-100 border-2 border-dashed border-slate-200 rounded-xl text-slate-400">
        <div className="w-14 h-14 rounded-full bg-slate-200 flex items-center justify-center mb-3">
          <ImageIcon size={28} className="opacity-50" />
        </div>
        <p className="text-sm font-medium">Visuals appear at the key moment.</p>
      </div>
    );
  }

  if (failed) {
    return (
      <div className="w-full h-full min-h-[280px] flex flex-col items-center justify-center bg-slate-100 border border-slate-200 rounded-xl text-slate-400">
        <ImageIcon size={28} className="mb-2 opacity-50" />
        <p className="text-sm font-medium">Visual could not be loaded.</p>
      </div>
    );
  }

  return (
    <div className="w-full h-full min-h-[280px] flex items-center justify-center bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm relative group">
      <img
        key={src}
        src={src}
        alt="Illustration for the current explanation"
        className="w-full h-full max-h-full max-w-full object-contain transition-transform duration-700 group-hover:scale-[1.02]"
        onError={() => setFailed(true)}
        onLoad={() => setFailed(false)}
      />
    </div>
  );
}
