export const filterCatalogItems = (items, queryText) => {
  const normalized = queryText.trim().toLowerCase()
  if (!normalized) return items
  return items.filter(
    (item) =>
      item.title.toLowerCase().includes(normalized) ||
      item.category.toLowerCase().includes(normalized) ||
      item.description.toLowerCase().includes(normalized)
  )
}

export const groupCatalogByCategory = (items) =>
  items.reduce((acc, item) => {
    const groupKey = item.category
    if (!acc[groupKey]) acc[groupKey] = []
    acc[groupKey].push(item)
    return acc
  }, {})
