/** Shown the moment a tab is tapped, while the page's data loads. */
export default function Loading() {
  return (
    <div className="space-y-3 pb-6" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-9 w-40 !rounded-xl" />
      <div className="skeleton h-40" />
      <div className="skeleton h-24" />
      <div className="skeleton h-24" />
      <div className="skeleton h-24" />
    </div>
  );
}
