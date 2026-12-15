import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { cn } from '@/lib/utils'

export function CatalogCard({
  title,
  category,
  description,
  children,
  className,
  contentClassName,
}) {
  return (
    <Card className={cn('flex flex-col overflow-hidden', className)}>
      <CardHeader className="border-b bg-muted/25 pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm font-semibold">{title}</CardTitle>
          {category ? (
            <Badge variant="secondary" className="shrink-0 text-[10px]">
              {category}
            </Badge>
          ) : null}
        </div>
        {description ? (
          <CardDescription className="text-xs">{description}</CardDescription>
        ) : null}
      </CardHeader>
      <CardContent
        className={cn(
          'flex flex-1 flex-col justify-center gap-3 p-4',
          contentClassName
        )}
      >
        {children}
      </CardContent>
    </Card>
  )
}
