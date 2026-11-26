// Shows the first `revealed` steps. The player computes `revealed` from playback time.
export function StepRail({ steps, revealed }: { steps: string[]; revealed: number }) {
  if (revealed <= 0) return null;
  return (
    <ol className="mt-3 space-y-2">
      {steps.slice(0, revealed).map((s, i) => (
        <li key={i} className="flex items-start gap-2">
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm text-white">
            {i + 1}
          </span>
          <span>{s}</span>
        </li>
      ))}
    </ol>
  );
}
