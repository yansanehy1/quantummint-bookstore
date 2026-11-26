import { useState } from 'react';

export function VisualPane({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);

  if (!src) return <div className="text-gray-400">Visual appears at the key moment.</div>;
  if (failed) return <div className="text-gray-400">Visual could not be loaded.</div>;

  return (
    <div className="flex h-full w-full items-center justify-center rounded border bg-white">
      <img
        key={src}
        src={src}
        alt="Illustration for the current explanation"
        className="max-h-full max-w-full object-contain"
        onError={() => setFailed(true)}
        onLoad={() => setFailed(false)}
      />
    </div>
  );
}
