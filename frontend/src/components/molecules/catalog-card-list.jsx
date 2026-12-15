import { useMemo } from 'react'
import { CatalogCard } from '@/components/molecules/catalog-card'
import { filterCatalogItems } from '@/utils/catalog-helpers'

const ALL_CATEGORY = 'Semua'

export function CatalogCardList({
  items,
  searchQuery = '',
  selectedCategory = ALL_CATEGORY,
}) {
  const filteredItems = useMemo(() => {
    const bySearch = filterCatalogItems(items, searchQuery)
    if (selectedCategory === ALL_CATEGORY) return bySearch
    return bySearch.filter((item) => item.category === selectedCategory)
  }, [items, searchQuery, selectedCategory])

  return filteredItems.map((item) => (
    <CatalogCard
      key={item.id}
      title={item.title}
      category={item.category}
      description={item.description}
      className={item.full_width ? 'md:col-span-2 xl:col-span-3' : ''}
    >
      {item.render()}
    </CatalogCard>
  ))
}
