import type { IconName } from '$lib/icons'
import type { BenchmarkLevel } from './benchmark'

export interface BenchmarkPresentation {
  icon: IconName
  class: string
}

export const BENCHMARK_PRESENTATION: Record<BenchmarkLevel, BenchmarkPresentation> = {
  excellent: {
    icon: 'signalExcellent',
    class: 'text-(--foreground)',
  },
  good: {
    icon: 'signalGood',
    class: 'text-[color-mix(in_srgb,var(--foreground)_50%,var(--warn)_50%)]',
  },
  moderate: {
    icon: 'signalModerate',
    class: 'text-(--warn)',
  },
  weak: {
    icon: 'signalWeak',
    class: 'text-[color-mix(in_srgb,var(--warn)_50%,var(--destructive)_50%)]',
  },
  poor: {
    icon: 'signalPoor',
    class: 'text-(--destructive)',
  },
}
