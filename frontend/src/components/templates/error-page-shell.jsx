import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Home, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'

export function ErrorPageShell({
  code,
  badgeLabel,
  badgeVariant = 'outline',
  badgeClassName,
  title,
  description,
  icon,
  subIcon,
  iconContainerClassName,
  glowPrimaryClassName,
  glowSecondaryClassName,
  tipsTitle,
  tipsIcon,
  tips,
}) {
  const navigate = useNavigate()

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-background p-4 text-foreground selection:bg-primary/20">
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-30 dark:opacity-20">
        <div
          className={`h-[450px] w-[450px] rounded-full blur-[120px] ${glowPrimaryClassName}`}
        />
        <div
          className={`h-[350px] w-[350px] rounded-full blur-[100px] ${glowSecondaryClassName}`}
        />
      </div>

      <div
        className="pointer-events-none absolute inset-0 opacity-[0.03] dark:opacity-[0.04]"
        style={{
          backgroundImage: 'radial-gradient(currentColor 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />

      <Card className="relative z-10 w-full max-w-lg border-border/80 bg-card/85 shadow-2xl backdrop-blur-xl">
        <CardHeader className="pb-2 text-center">
          <div className="mx-auto mb-4 flex flex-col items-center gap-3">
            <div
              className={`relative flex size-16 items-center justify-center rounded-2xl border shadow-inner ${iconContainerClassName}`}
            >
              {icon}
              <div className="absolute -right-1 -bottom-1 flex size-6 items-center justify-center rounded-full border border-border bg-background text-muted-foreground shadow-sm">
                {subIcon}
              </div>
            </div>
            <Badge
              variant={badgeVariant}
              className={`px-2.5 py-1 text-xs font-semibold tracking-wide uppercase ${badgeClassName || ''}`}
            >
              {badgeLabel}
            </Badge>
          </div>

          <div className="space-y-1">
            <h1 className="font-heading text-6xl font-extrabold tracking-tight text-foreground/90 sm:text-7xl">
              {code}
            </h1>
            <CardTitle className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {title}
            </CardTitle>
          </div>

          <CardDescription className="mx-auto max-w-sm pt-1 text-sm leading-relaxed text-muted-foreground">
            {description}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4 pt-2">
          <div className="space-y-2 rounded-lg border border-border/60 bg-muted/40 p-3.5 text-xs text-muted-foreground">
            <div className="flex items-center gap-2 font-medium text-foreground">
              {tipsIcon}
              <span>{tipsTitle}</span>
            </div>
            <ul className="list-inside list-disc space-y-1 pl-1 text-[11px] leading-relaxed">
              {tips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </div>
        </CardContent>

        <Separator className="opacity-60" />

        <CardFooter className="flex flex-col gap-2.5 pt-4 sm:flex-row">
          <Button
            variant="outline"
            className="h-9 w-full cursor-pointer gap-2 text-xs font-medium sm:w-1/2"
            onClick={() => navigate(-1)}
          >
            <ArrowLeft className="size-3.5" />
            Kembali
          </Button>
          <Button
            className="h-9 w-full cursor-pointer gap-2 text-xs font-medium sm:w-1/2"
            onClick={() => navigate('/')}
          >
            <Home className="size-3.5" />
            Kembali ke Beranda
          </Button>
        </CardFooter>

        <div className="pb-4 text-center">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
          >
            <RefreshCw className="size-3" />
            Muat ulang halaman
          </button>
        </div>
      </Card>
    </div>
  )
}
