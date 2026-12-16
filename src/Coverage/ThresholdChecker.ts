import type { Istanbun } from '@@types/Istanbun'
import type { CoverageSummary } from 'istanbul-lib-coverage'

export const METRICS: Istanbun.Metric[] = ['statements', 'branches', 'functions', 'lines']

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
      // Without any file the percentage is the text "Unknown".
      const percentage: number = Number(summary[metric].pct) || 0
      if (threshold === undefined || percentage >= threshold) {
        return []
      }

      return [`Coverage for ${metric} (${percentage}%) does not meet the threshold (${threshold}%)`]
    })
  }

  /**
   * One message per metric whose threshold can go up by at least a whole percent, when the
   * thresholds ask for hints. A metric without anything to cover gives no hint.
   *
   * @param {CoverageSummary} summary The coverage of all files together.
   * @param {Istanbun.Thresholds} thresholds Minimum percentage per metric and the `hint` switch.
   *
   * @public
   */
  public findHints(summary: CoverageSummary, thresholds: Istanbun.Thresholds): string[] {
    if (thresholds.hint !== true) {
      return []
    }

    return METRICS.flatMap((metric: Istanbun.Metric): string[] => {
      const threshold: number | undefined = thresholds[metric]
      const reachable: number = Math.floor(summary[metric].pct)
      if (threshold === undefined || summary[metric].total === 0 || reachable <= threshold) {
        return []
      }

      return [
        `Coverage for ${metric} is ${summary[metric].pct}%: the threshold of ${threshold}% can be raised to ${reachable}%`,
      ]
    })
  }
}

export const thresholdChecker: ThresholdChecker = new ThresholdChecker()
