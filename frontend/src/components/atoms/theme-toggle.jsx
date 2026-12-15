import { MoonIcon, SunIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

export function ThemeToggle({ isDark, onToggle }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onToggle}
            aria-label={isDark ? 'Aktifkan light mode' : 'Aktifkan dark mode'}
          >
            {isDark ? <SunIcon className="size-4" /> : <MoonIcon className="size-4" />}
            <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>
          </Button>
        }
      />
      <TooltipContent>
        {isDark ? 'Ganti ke Light Mode' : 'Ganti ke Dark Mode'}
      </TooltipContent>
    </Tooltip>
  )
}
