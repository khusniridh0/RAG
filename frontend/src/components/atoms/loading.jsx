export function LoadingPage({ children }) {
  return (
    <div className="flex min-h-screen min-w-screen items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-3">
        <div className="size-8 animate-spin rounded-full border-3 border-primary border-t-transparent" />
        <p className="animate-pulse text-xs text-muted-foreground">{children}</p>
      </div>
    </div>
  )
}

export function Loading({ children }) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-3">
        <div className="size-8 animate-spin rounded-full border-3 border-primary border-t-transparent" />
        <p className="animate-pulse text-xs text-muted-foreground">{children}</p>
      </div>
    </div>
  )
}

export function LoadingInline({ children }) {
  return (
    <div className="flex items-center justify-center gap-3 bg-background">
      <div className="size-8 animate-spin rounded-full border-3 border-primary border-t-transparent" />
      <p className="animate-pulse text-xs text-muted-foreground">{children}</p>
    </div>
  )
}

export function LoadingSingle() {
  return (
    <div className="size-8 animate-spin rounded-full border-3 border-primary border-t-transparent" />
  )
}
