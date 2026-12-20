interface BrandMarkProps {
  size?: number
  className?: string
}

export function BrandMark({ size = 44, className = '' }: BrandMarkProps) {
  return (
    <img
      src="/logo-192.png"
      alt="Okulist AI logo"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`shrink-0 object-contain select-none ${className}`}
      draggable={false}
    />
  )
}
