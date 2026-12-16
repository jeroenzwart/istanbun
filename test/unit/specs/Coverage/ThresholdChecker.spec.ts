import ThresholdChecker from '@/Coverage/ThresholdChecker'
import { describe, expect, it } from 'bun:test'
import { createCoverageSummary, type CoverageSummary } from 'istanbul-lib-coverage'

describe('@/Coverage/ThresholdChecker', (): void => {
  const checker: ThresholdChecker = new ThresholdChecker()
  const summary: CoverageSummary = createCoverageSummary({
    lines: { total: 200, covered: 183, skipped: 0, pct: 91.5 },
    statements: { total: 200, covered: 183, skipped: 0, pct: 91.5 },
    functions: { total: 10, covered: 7, skipped: 0, pct: 70 },
    branches: { total: 0, covered: 0, skipped: 0, pct: 100 },
  })

  it('should name every metric that stays below its threshold', (): void => {
    expect(checker.findFailures(summary, { lines: 91.5, functions: 80, branches: 100 })).toEqual([
      'Coverage for functions (70%) does not meet the threshold (80%)',
    ])
  })
})
