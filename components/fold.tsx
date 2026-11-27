/** A card that starts closed: a title, a one-line preview, and the rest on tap. */
export function Fold({ title, preview, right, children, open = false, id }: { title: string; preview?: React.ReactNode; right?: string; children: React.ReactNode; open?: boolean; id?: string }) {
  return (
    <details id={id} className="card group scroll-mt-4" open={open}>
      <summary className="flex cursor-pointer list-none items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2"><h2>{title}</h2>{right && <span className="muted shrink-0 text-xs">{right}</span>}</span>
          {preview && <span className="muted mt-0.5 block truncate text-sm group-open:hidden">{preview}</span>}
        </span>
        <span className="muted text-lg leading-none transition-transform group-open:rotate-90" aria-hidden>›</span>
      </summary>
      <div className="mt-3 space-y-3">{children}</div>
    </details>
  );
}
