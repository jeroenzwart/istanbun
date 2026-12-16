import type { Istanbun as IstanbunTypes } from '@@types/Istanbun'
import { bunfigReader } from '@/Config/BunfigReader'
import CoveragePlan from '@/Config/CoveragePlan'
import CoverageCollector from '@/Coverage/CoverageCollector'
import { patchCoverageCalculator } from '@/Coverage/PatchCoverageCalculator'
import { thresholdChecker } from '@/Coverage/ThresholdChecker'
import IstanbunError from '@/Errors/IstanbunError'
import IstanbulReportWriter from '@/Report/IstanbulReportWriter'
import { reportOpener } from '@/Report/ReportOpener'
import BunTestRunner from '@/Runner/BunTestRunner'
import { createCoverageMap, type CoverageMap, type CoverageSummary } from 'istanbul-lib-coverage'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'

export default class Istanbun {
  private readonly options: IstanbunTypes.Options
  private readonly workingDirectory: string
  private readonly plan: CoveragePlan
  private readonly reportWriter: IstanbulReportWriter
  private readonly collector: CoverageCollector
  private readonly outputDirectory: string
  private hasFailedThreshold: boolean = false
  private htmlPageToOpen: string | undefined = undefined
  private ownLcovOutput: string | undefined = undefined
  private lastCoverageMap: CoverageMap = createCoverageMap({})

  /**
   * Create an istanbun instance. Reads bunfig.toml and validates the configuration, so every
   * configuration error surfaces before `bun test` starts.
   *
   * @param {IstanbunTypes.Options} options Options; unset values fall back to bunfig.toml.
   *
   * @throws {IstanbunError} Any configuration error (see IstanbunErrorCode).
   *
   * @public
   */
  public static create(options: IstanbunTypes.Options = {}): Istanbun {
    const workingDirectory: string = resolve(options.workingDirectory ?? process.cwd())
    const plan: CoveragePlan = CoveragePlan.create(bunfigReader.read(workingDirectory), options)

    return new Istanbun(options, workingDirectory, plan)
  }

  /**
   * Validate the option combination and the reporter names.
   *
   * @param {IstanbunTypes.Options} options The caller's options.
   * @param {string} workingDirectory Absolute working directory.
   * @param {CoveragePlan} plan The resolved plan.
   *
   * @throws {IstanbunError} WATCH_WITH_LCOV_FILE when both watch and lcovPath are set.
   * @throws {IstanbunError} OPEN_WITHOUT_HTML_REPORT when open is set without an html reporter.
   * @throws {IstanbunError} GIT_DIFF_FAILED when git cannot compare with the changedSince reference.
   * @throws {IstanbunError} UNKNOWN_REPORTER
   *
   * @public
   */
  public constructor(options: IstanbunTypes.Options, workingDirectory: string, plan: CoveragePlan) {
    if (options.watch === true && options.lcovPath !== undefined) {
      throw new IstanbunError(
        'WATCH_WITH_LCOV_FILE',
        'Watch mode cannot be combined with an existing lcov file',
      )
    }

    this.options = options
    this.workingDirectory = workingDirectory
    this.plan = plan
    this.outputDirectory = resolve(workingDirectory, plan.outputDirectory)
    this.collector = CoverageCollector.create(plan, workingDirectory)
    if (options.open === true) {
      this.htmlPageToOpen = this.resolveHtmlPage(plan.reporters)
    }
    if (options.changedSince !== undefined) {
      patchCoverageCalculator.readChangedLines(options.changedSince, workingDirectory)
    }
    this.reportWriter = IstanbulReportWriter.create(
      this.outputDirectory,
      plan.reporterOptions,
      workingDirectory,
      plan.watermarks,
    )
    this.reportWriter.validate(plan.reporters)
  }

  /**
   * Run `bun test` (or convert the given coverage files) and write the reports. The coverage map
   * in the result is empty when `bun test` was interrupted before it wrote any coverage. The
   * exit code is 1 when the tests pass and the coverage stays below a threshold.
   *
   * @throws {IstanbunError} LCOV_FILE_NOT_FOUND, INVALID_LCOV, INVALID_COVERAGE_JSON
   *
   * @public
   */
  public async run(): Promise<IstanbunTypes.Result> {
    if (this.options.lcovPath !== undefined) {
      const lcovPaths: string[] = [this.options.lcovPath]
        .flat()
        .map((lcovPath: string): string => this.resolveLcovFile(lcovPath))
      await this.report(lcovPaths)

      return { exitCode: this.resolveExitCode(0), coverageMap: this.lastCoverageMap }
    }

    const runner: BunTestRunner = BunTestRunner.create(
      this.workingDirectory,
      this.plan,
      this.options.watch === true,
    )
    const exitCode: number = await runner.run(
      this.options.bunTestArguments ?? [],
      (lcovPath: string): Promise<void> => this.report([lcovPath]),
    )

    return { exitCode: this.resolveExitCode(exitCode), coverageMap: this.lastCoverageMap }
  }

  /**
   * A run that passes its tests still fails when the last report missed a threshold.
   *
   * @param {number} exitCode The exit code of `bun test`, or 0 when no tests ran.
   *
   * @private
   */
  private resolveExitCode(exitCode: number): number {
    return exitCode === 0 && this.hasFailedThreshold === true ? 1 : exitCode
  }

  /**
   * The html page to open after the first report.
   *
   * @param {string[]} reporters The reporter names of this run.
   *
   * @throws {IstanbunError} OPEN_WITHOUT_HTML_REPORT
   *
   * @private
   */
  private resolveHtmlPage(reporters: string[]): string {
    const entryPoint: string | undefined = reportOpener.findEntryPoint(reporters)
    if (entryPoint === undefined) {
      throw new IstanbunError(
        'OPEN_WITHOUT_HTML_REPORT',
        'There is no html report to open',
        'Add the html, html-spa or lcov reporter.',
      )
    }

    return join(this.outputDirectory, entryPoint)
  }

  /**
   * Resolve a user-supplied lcov path and make sure it exists.
   *
   * @param {string} lcovPath The path from the options.
   *
   * @throws {IstanbunError} LCOV_FILE_NOT_FOUND
   *
   * @private
   */
  private resolveLcovFile(lcovPath: string): string {
    const resolved: string = resolve(this.workingDirectory, lcovPath)
    if (existsSync(resolved) === false) {
      throw new IstanbunError('LCOV_FILE_NOT_FOUND', `lcov file not found: ${resolved}`)
    }

    return resolved
  }

  /**
   * One report cycle: read → collect → write → check → notify. The `lcov` and `lcovonly`
   * reporters write lcov.info into the output directory, which may be the directory the watcher
   * is watching. A cycle that reads back what the previous cycle wrote is skipped, which stops
   * that feedback loop without skipping a rerun that left the coverage unchanged.
   *
   * @param {string[]} inputPaths Absolute paths to lcov or Istanbul json files.
   *
   * @private
   */
  private async report(inputPaths: string[]): Promise<void> {
    const contents: string[] = await this.readInputs(inputPaths)
    const content: string = contents.join('\n')
    if (content === this.ownLcovOutput) {
      return
    }

    const coverageMap: CoverageMap = this.collector.collect(inputPaths, contents)
    const notes: string[] = this.createNotes(coverageMap)
    this.reportWriter.write(coverageMap, this.plan.reporters, notes)
    process.stdout.write(notes.map((note: string): string => `${note}\n`).join(''))
    this.lastCoverageMap = coverageMap
    this.hasFailedThreshold = this.checkThresholds(coverageMap)
    this.options.onReport?.(coverageMap)
    this.openHtmlPageOnce()

    const written: string = (await this.readInputs(inputPaths)).join('\n')
    this.ownLcovOutput = written === content ? undefined : written
  }

  /**
   * The lines that go with the reports: the patch coverage, when asked for.
   *
   * @param {CoverageMap} coverageMap The coverage of this cycle.
   *
   * @private
   */
  private createNotes(coverageMap: CoverageMap): string[] {
    if (this.options.changedSince === undefined) {
      return []
    }

    return [
      patchCoverageCalculator.describe(
        coverageMap,
        this.options.changedSince,
        this.workingDirectory,
      ),
    ]
  }

  /**
   * Print the thresholds the coverage misses and the hints to raise them.
   *
   * @param {CoverageMap} coverageMap The coverage of this cycle.
   *
   * @private
   */
  private checkThresholds(coverageMap: CoverageMap): boolean {
    const summary: CoverageSummary = coverageMap.getCoverageSummary()
    const failures: string[] = thresholdChecker.findFailures(summary, this.plan.thresholds)
    const hints: string[] = thresholdChecker.findHints(summary, this.plan.thresholds)
    for (const message of [...failures, ...hints]) {
      process.stderr.write(`istanbun: ${message}\n`)
    }

    return failures.length > 0
  }

  /**
   * Open the html report after the first report cycle, not again on every watch rerun.
   *
   * @private
   */
  private openHtmlPageOnce(): void {
    if (this.htmlPageToOpen === undefined) {
      return
    }

    reportOpener.open(this.htmlPageToOpen)
    this.htmlPageToOpen = undefined
  }

  /**
   * Read the content of every coverage file.
   *
   * @param {string[]} inputPaths Absolute paths to lcov or Istanbul json files.
   *
   * @private
   */
  private readInputs(inputPaths: string[]): Promise<string[]> {
    return Promise.all(
      inputPaths.map((inputPath: string): Promise<string> => Bun.file(inputPath).text()),
    )
  }
}
