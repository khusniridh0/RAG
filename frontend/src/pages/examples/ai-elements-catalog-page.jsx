import { useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { AI_ELEMENTS_CATALOG_META } from '@/constants/catalog-meta'
import { AiElementsAgentCatalog } from '@/components/organisms/ai-elements-agent-catalog'
import { AiElementsOutputCatalog } from '@/components/organisms/ai-elements-output-catalog'
import { AiElementsThreadCatalog } from '@/components/organisms/ai-elements-thread-catalog'
import { filterCatalogItems } from '@/utils/catalog-helpers'

const ALL_CATEGORY = 'Semua'

export function AiElementsCatalogPage({ searchQuery }) {
  const [selectedCategory, setSelectedCategory] = useState(ALL_CATEGORY)

  const categories = useMemo(
    () => [
      ALL_CATEGORY,
      ...new Set(AI_ELEMENTS_CATALOG_META.map((item) => item.category)),
    ],
    []
  )

  const matchedCount = useMemo(() => {
    const bySearch = filterCatalogItems(AI_ELEMENTS_CATALOG_META, searchQuery)
    if (selectedCategory === ALL_CATEGORY) return bySearch.length
    return bySearch.filter((item) => item.category === selectedCategory).length
  }, [searchQuery, selectedCategory])

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-heading text-xl font-semibold tracking-tight">
              Katalog AI Elements
            </h1>
            <Badge variant="secondary">{matchedCount} pola</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Tahap 2 — Seluruh 21 pola antarmuka agentic berbasis komponen shadcn/ui.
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
          Tidak ada pola AI Elements yang cocok dengan pencarian &ldquo;{searchQuery}&rdquo;.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <AiElementsThreadCatalog
            searchQuery={searchQuery}
            selectedCategory={selectedCategory}
          />
          <AiElementsAgentCatalog
            searchQuery={searchQuery}
            selectedCategory={selectedCategory}
          />
          <AiElementsOutputCatalog
            searchQuery={searchQuery}
            selectedCategory={selectedCategory}
          />
        </div>
      )}
    </section>
  )
}
