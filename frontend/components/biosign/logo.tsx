import { Leaf } from 'lucide-react'

export function Logo({
  className = '',
  markClassName = 'text-primary',
}: {
  className?: string
  markClassName?: string
}) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <Leaf className={`size-8 fill-current ${markClassName}`} aria-hidden="true" />
      <span className="text-2xl font-bold tracking-tight">BioSign</span>
    </div>
  )
}
