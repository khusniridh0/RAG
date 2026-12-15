import { useMemo } from 'react'
import { Badge } from '@/components/ui/badge'
import { TYPESET_CATALOG_META } from '@/constants/catalog-meta'
import { TypesetShowcase } from '@/components/organisms/typeset-showcase'
import { filterCatalogItems } from '@/utils/catalog-helpers'

export function TypesetCatalogPage({ searchQuery }) {
  const matchedCount = useMemo(
    () => filterCatalogItems(TYPESET_CATALOG_META, searchQuery).length,
    [searchQuery]
  )

  return (
    <section className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="font-heading text-xl font-semibold tracking-tight">
            Katalog Typeset
          </h1>
          <Badge variant="secondary">{matchedCount} modul</Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Tahap 3 — Preset tipografi, kontrol rhythm, responsive table, opt-out, dan stabilitas streaming.
        </p>
      </div>

      <TypesetShowcase searchQuery={searchQuery} />
    </section>
  )
}
