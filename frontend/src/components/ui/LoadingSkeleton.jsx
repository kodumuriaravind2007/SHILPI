export function LoadingSkeleton({ count = 3, heightClass = 'h-28', gridClass = 'grid grid-cols-1 md:grid-cols-2 gap-3' }) {
  return (
    <div className={gridClass}>
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className={`skeleton ${heightClass}`} />
      ))}
    </div>
  )
}
