import { cn } from '@/lib/utils'

export function ShimmerText({ children, className }) {
  return (
    <span
      className={cn(
        'inline-block bg-linear-to-r from-muted-foreground via-foreground to-muted-foreground bg-size-[200%_100%] bg-clip-text text-transparent animate-pulse',
        className
      )}
    >
      {children}
    </span>
  )
}
