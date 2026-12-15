import { useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { SHADCN_CATALOG_META } from '@/constants/catalog-meta'
import { ShadcnAgenticCatalog } from '@/components/organisms/shadcn-agentic-catalog'
import { ShadcnBasicCatalog } from '@/components/organisms/shadcn-basic-catalog'
import { ShadcnDataCatalog } from '@/components/organisms/shadcn-data-catalog'
import { ShadcnFormCatalog } from '@/components/organisms/shadcn-form-catalog'
import { ShadcnOverlayCatalog } from '@/components/organisms/shadcn-overlay-catalog'
import { filterCatalogItems } from '@/utils/catalog-helpers'

const ALL_CATEGORY = 'Semua'

export function ShadcnCatalogPage({ searchQuery }) {
  const [selectedCategory, setSelectedCategory] = useState(ALL_CATEGORY)

  const categories = useMemo(
    () => [ALL_CATEGORY, ...new Set(SHADCN_CATALOG_META.map((item) => item.category))],
    []
  )

  const matchedCount = useMemo(() => {
    const bySearch = filterCatalogItems(SHADCN_CATALOG_META, searchQuery)
    if (selectedCategory === ALL_CATEGORY) return bySearch.length
    return bySearch.filter((item) => item.category === selectedCategory).length
  }, [searchQuery, selectedCategory])

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-heading text-xl font-semibold tracking-tight">
              Katalog Komponen shadcn/ui
            </h1>
            <Badge variant="secondary">{matchedCount} komponen</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Tahap 1 — Preview interaktif seluruh komponen shadcn/ui dengan data mock.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {categories.map((category) => (
            <Button
              key={category}
              type="button"
              size="xs"
              variant={selectedCategory === category ? 'default' : 'outline'}
              onClick={() => setSelectedCategory(category)}
            >
              {category}
            </Button>
          ))}
        </div>
      </div>

      {matchedCount === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          Tidak ada komponen yang cocok dengan pencarian &ldquo;{searchQuery}&rdquo;.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <ShadcnBasicCatalog
            searchQuery={searchQuery}
            selectedCategory={selectedCategory}
          />
          <ShadcnFormCatalog
            searchQuery={searchQuery}
            selectedCategory={selectedCategory}
          />
          <ShadcnOverlayCatalog
            searchQuery={searchQuery}
            selectedCategory={selectedCategory}
          />
          <ShadcnDataCatalog
            searchQuery={searchQuery}
            selectedCategory={selectedCategory}
          />
          <ShadcnAgenticCatalog
            searchQuery={searchQuery}
            selectedCategory={selectedCategory}
          />
        </div>
      )}
    </section>
  )
}
