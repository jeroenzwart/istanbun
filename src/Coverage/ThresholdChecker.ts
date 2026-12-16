import type { Istanbun } from '@@types/Istanbun'
import type { CoverageSummary } from 'istanbul-lib-coverage'

const METRICS: Istanbun.Metric[] = ['statements', 'branches', 'functions', 'lines']

export default class ThresholdChecker {
  /**
   * One message per metric whose coverage of all files together stays below its threshold.
   *
   * @param {CoverageSummary} summary The coverage of all files together.
   * @param {Istanbun.Thresholds} thresholds Minimum percentage per metric.
   *
   * @public
   */
  public findFailures(summary: CoverageSummary, thresholds: Istanbun.Thresholds): string[] {
    return METRICS.flatMap((metric: Istanbun.Metric): string[] => {
      const threshold: number | undefined = thresholds[metric]
      const percentage: number = summary[metric].pct
      if (threshold === undefined || percentage >= threshold) {
        return []
      }

      return [`Coverage for ${metric} (${percentage}%) does not meet the threshold (${threshold}%)`]
    })
  }
}

export const thresholdChecker: ThresholdChecker = new ThresholdChecker()
