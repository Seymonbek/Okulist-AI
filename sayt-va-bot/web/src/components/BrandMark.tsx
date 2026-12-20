interface BrandMarkProps {
  className?: string
}

/** Custom Okulist AI logo */
export function BrandMark({ className = 'h-10 w-10' }: BrandMarkProps) {
  return (
    <img
      src="/logo-192.png"
      alt="Okulist AI"
      className={`shrink-0 object-contain select-none ${className}`}
      draggable={false}
    />
  )
}
