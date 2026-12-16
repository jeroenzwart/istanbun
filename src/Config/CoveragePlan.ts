import type { Bunfig, Istanbun } from '@@types/Istanbun'
import { METRICS } from '@/Coverage/ThresholdChecker'
import IstanbunError from '@/Errors/IstanbunError'

const COVERAGE_DIRECTORY_FLAG: string = '--coverage-dir'

export default class CoveragePlan {
  /** Reporter names after applying CLI → [istanbun] → default precedence. */
  public readonly reporters: string[]
  /** Output directory (relative to the working directory) after precedence. */
  public readonly outputDirectory: string
  /** Options per reporter name after options → [istanbun.reporterOptions] precedence. */
  public readonly reporterOptions: Istanbun.ReporterOptions
  /** Watermarks after options → [istanbun.watermarks] precedence; Istanbul fills in the rest. */
  public readonly watermarks: Istanbun.Watermarks
  /** Globs of source files to report when no test loaded them, after options → [istanbun].all precedence. */
  public readonly all: string[]
  /** Globs the report is limited to, after options → [istanbun].include precedence; empty means every file. */
  public readonly include: string[]
  /** Minimum percentages after options → [istanbun.thresholds] precedence. */
  public readonly thresholds: Istanbun.Thresholds
  /** Globs Bun leaves out of the coverage, which the unloaded files must respect too. */
  public readonly ignoredPaths: string[]
  /** Flags to add to `bun test`, without `--coverage-dir` (the runner adds it when needed). */
  public readonly bunTestFlags: string[]
  /** Where Bun will write lcov.info, or undefined when the runner must create a temporary directory. */
  public readonly lcovDirectory: string | undefined

  /**
   * Decide how `bun test` is invoked and where its lcov output lands.
   *
   * @param {Bunfig.Config} bunfig The parsed bunfig sections.
   * @param {Istanbun.Options} options The caller's options.
   *
   * @public
   */
  public static create(bunfig: Bunfig.Config, options: Istanbun.Options): CoveragePlan {
    return new CoveragePlan(bunfig, options)
  }

  /**
   * Apply the precedence rules and validate the result.
   *
   * @param {Bunfig.Config} bunfig The parsed bunfig sections.
   * @param {Istanbun.Options} options The caller's options.
   *
   * @throws {IstanbunError} INVALID_REPORTER_LIST when the reporter list is empty.
   * @throws {IstanbunError} INVALID_THRESHOLD when a threshold is not a percentage for a metric.
   * @throws {IstanbunError} COVERAGE_DIRECTORY_ARGUMENT when bun test gets --coverage-dir.
   * @throws {IstanbunError} LCOV_REPORTER_NOT_CONFIGURED when bunfig pins reporters without lcov.
   *
   * @public
   */
  public constructor(bunfig: Bunfig.Config, options: Istanbun.Options) {
    this.reporters = options.reporters ?? bunfig.istanbun.reporters ?? ['text']
    if (this.reporters.length === 0) {
      throw new IstanbunError('INVALID_REPORTER_LIST', 'At least one reporter is required')
    }

    this.outputDirectory =
      options.outputDirectory ?? bunfig.istanbun.outputDir ?? bunfig.test.coverageDir ?? 'coverage'
    this.reporterOptions = options.reporterOptions ?? bunfig.istanbun.reporterOptions ?? {}
    this.watermarks = options.watermarks ?? bunfig.istanbun.watermarks ?? {}
    this.all = options.all ?? bunfig.istanbun.all ?? []
    this.include = options.include ?? bunfig.istanbun.include ?? []
    this.thresholds = options.thresholds ?? bunfig.istanbun.thresholds ?? {}
    this.rejectInvalidThresholds()
    this.ignoredPaths = bunfig.test.coveragePathIgnorePatterns ?? []
    this.lcovDirectory = bunfig.test.coverageDir

    const willRunBunTest: boolean = options.lcovPath === undefined
    if (willRunBunTest === true) {
      this.rejectCoverageDirectoryArgument(options.bunTestArguments ?? [])
    }
    this.bunTestFlags = this.resolveBunTestFlags(bunfig.test, willRunBunTest)
  }

  /**
   * A threshold that is silently left out would let a run pass that should fail. A number
   * between 0 and 1 is a fraction, as Bun's own coverageThreshold takes, and not a percentage.
   *
   * @throws {IstanbunError} INVALID_THRESHOLD
   *
   * @private
   */
  private rejectInvalidThresholds(): void {
    for (const [metric, value] of Object.entries(this.thresholds) as [string, unknown][]) {
      const isMetric: boolean = (METRICS as string[]).includes(metric)
      const isPercentage: boolean = typeof value === 'number' && (value === 0 || value >= 1)
      if (metric === 'hint' || (isMetric === true && isPercentage === true)) {
        continue
      }

      throw new IstanbunError(
        'INVALID_THRESHOLD',
        `Threshold ${metric} = ${JSON.stringify(value)} is not a percentage for a metric`,
        `Use ${METRICS.join(', ')} with a percentage, such as 90.`,
      )
    }
  }

  /**
   * The last --coverage-dir wins in Bun, so one in the arguments for `bun test` would send
   * lcov.info to a directory istanbun does not read.
   *
   * @param {string[]} bunTestArguments The arguments passed through to `bun test`.
   *
   * @throws {IstanbunError} COVERAGE_DIRECTORY_ARGUMENT
   *
   * @private
   */
  private rejectCoverageDirectoryArgument(bunTestArguments: string[]): void {
    const hasCoverageDirectory: boolean = bunTestArguments.some(
      (argument: string): boolean =>
        argument === COVERAGE_DIRECTORY_FLAG || argument.startsWith(`${COVERAGE_DIRECTORY_FLAG}=`),
    )
    if (hasCoverageDirectory === false) {
      return
    }

    throw new IstanbunError(
      'COVERAGE_DIRECTORY_ARGUMENT',
      'bun test cannot get --coverage-dir through istanbun, because istanbun decides where lcov.info is written',
      'Use --output-dir for the report directory, or set [test].coverageDir in bunfig.toml.',
    )
  }

  /**
   * bunfig `coverageReporter` overrides the CLI flag (measured on Bun 1.4.2), so the flag is
   * only useful when bunfig does not set it, and lcov is impossible when bunfig sets it without lcov.
   *
   * @param {Bunfig.TestSection} test The [test] section.
   * @param {boolean} willRunBunTest False when an existing lcov file is converted.
   *
   * @throws {IstanbunError} LCOV_REPORTER_NOT_CONFIGURED
   *
   * @private
   */
  private resolveBunTestFlags(test: Bunfig.TestSection, willRunBunTest: boolean): string[] {
    if (test.coverageReporter === undefined) {
      return ['--coverage', '--coverage-reporter=lcov']
    }

    if (willRunBunTest === true && test.coverageReporter.includes('lcov') === false) {
      throw new IstanbunError(
        'LCOV_REPORTER_NOT_CONFIGURED',
        'bunfig.toml sets [test].coverageReporter without "lcov", so bun test cannot write lcov.info',
        'Add "lcov" to coverageReporter in bunfig.toml, or remove the key.',
      )
    }

    return ['--coverage']
  }
}
