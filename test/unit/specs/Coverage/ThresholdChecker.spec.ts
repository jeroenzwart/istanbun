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

  it('should count a report without files as 0%', (): void => {
    expect(checker.findFailures(createCoverageSummary(), { lines: 90 })).toEqual([
      'Coverage for lines (0%) does not meet the threshold (90%)',
    ])
  })

  it('should give no hints unless asked for', (): void => {
    expect(checker.findHints(summary, { lines: 80 })).toEqual([])
  })

  it('should hint at the whole percent a threshold can be raised to', (): void => {
    // Branches have nothing to cover, functions miss their threshold, statements have none.
    expect(
      checker.findHints(summary, { lines: 80, functions: 80, branches: 50, hint: true }),
    ).toEqual(['Coverage for lines is 91.5%: the threshold of 80% can be raised to 91%'])
  })

  it('should give no hint when the threshold is already at the whole percent', (): void => {
    expect(checker.findHints(summary, { lines: 91, hint: true })).toEqual([])
  })
})
