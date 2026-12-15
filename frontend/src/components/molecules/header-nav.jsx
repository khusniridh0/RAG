import { LayersIcon, SearchIcon, XIcon } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ThemeToggle } from '@/components/atoms/theme-toggle'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CATALOG_TABS } from '@/constants/catalog-nav'
import { cn } from '@/lib/utils'

export function HeaderNav({
  searchQuery,
  onSearchChange,
  isDark,
  onToggleTheme,
}) {
  const location = useLocation()
  const navigate = useNavigate()

  const handleClearSearch = () => onSearchChange('')

  const handleNavigateTab = (tabPath) => {
    onSearchChange('')
    navigate(tabPath)
  }

  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <LayersIcon className="size-4" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-sm font-semibold leading-none">
              <span>UI Catalog</span>
              <Badge variant="outline" className="text-[10px]">
                Mock Preview
              </Badge>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              RAG Frontend Component Showcase
            </p>
          </div>
        </div>

        <nav
          aria-label="Navigasi katalog"
          className="flex items-center gap-1 rounded-lg border bg-muted/40 p-1"
        >
          {CATALOG_TABS.map((tab) => {
            const isActive = location.pathname === tab.path
            return (
              <Button
                key={tab.id}
                type="button"
                size="sm"
                variant={isActive ? 'default' : 'ghost'}
                onClick={() => handleNavigateTab(tab.path)}
                className={cn('gap-1.5', !isActive && 'text-muted-foreground')}
              >
                <span>{tab.label}</span>
                <Badge
                  variant={isActive ? 'secondary' : 'outline'}
                  className="hidden text-[10px] sm:inline-flex"
                >
                  {tab.badge_text}
                </Badge>
              </Button>
            )
          })}
        </nav>

        <div className="flex items-center gap-2">
          <div className="relative w-44 sm:w-56">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Cari komponen..."
              className="h-8 pr-7 pl-8 text-xs"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Hapus pencarian"
                className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <XIcon className="size-3.5" />
              </button>
            ) : null}
          </div>
          <ThemeToggle isDark={isDark} onToggle={onToggleTheme} />
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => navigate('/')}
          >
            Dashboard
          </Button>
        </div>
      </div>
    </header>
  )
}
