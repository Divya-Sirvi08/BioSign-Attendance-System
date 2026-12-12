'use client'

import { Palette } from 'lucide-react'
import { useTheme } from './theme-provider'

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggleTheme } = useTheme()
  const next = theme === 'lavender' ? 'Eucalyptus Breeze' : 'Lavender Elegance'

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next}`}
      className={`flex size-10 items-center justify-center rounded-full border border-border bg-card text-primary shadow-soft transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring ${className}`}
    >
      <Palette className="size-5" aria-hidden="true" />
    </button>
  )
}
