import type { Istanbun as IstanbunTypes, Lcov } from '@@types/Istanbun'
import { bunfigReader } from '@/Config/BunfigReader'
import CoveragePlan from '@/Config/CoveragePlan'
import { coverageMapFactory } from '@/Coverage/CoverageMapFactory'
import { unloadedFileScanner } from '@/Coverage/UnloadedFileScanner'
import IstanbunError from '@/Errors/IstanbunError'
import { lcovParser } from '@/Lcov/LcovParser'
import IstanbulReportWriter from '@/Report/IstanbulReportWriter'
import { reportOpener } from '@/Report/ReportOpener'
import BunTestRunner from '@/Runner/BunTestRunner'
import { createCoverageMap, type CoverageMap } from 'istanbul-lib-coverage'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'

export default class Istanbun {
  private readonly options: IstanbunTypes.Options
  private readonly workingDirectory: string
  private readonly plan: CoveragePlan
  private readonly reportWriter: IstanbulReportWriter
  private readonly outputDirectory: string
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
    if (options.open === true) {
      this.htmlPageToOpen = this.resolveHtmlPage(plan.reporters)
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
   * Run `bun test` (or convert the given lcov files) and write the reports. The coverage map in
   * the result is empty when `bun test` was interrupted before it wrote any coverage.
   *
   * @throws {IstanbunError} LCOV_FILE_NOT_FOUND, INVALID_LCOV
   *
   * @public
   */
  public async run(): Promise<IstanbunTypes.Result> {
    if (this.options.lcovPath !== undefined) {
      const lcovPaths: string[] = [this.options.lcovPath]
        .flat()
        .map((lcovPath: string): string => this.resolveLcovFile(lcovPath))
      await this.report(lcovPaths)

      return { exitCode: 0, coverageMap: this.lastCoverageMap }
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

    return { exitCode, coverageMap: this.lastCoverageMap }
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
   * One report cycle: read → parse → map → write → notify. Several files are concatenated; the
   * coverage map merges records of the same source file. The `lcov` and `lcovonly` reporters
   * write lcov.info into the output directory, which may be the directory the watcher is
   * watching. A cycle that reads back what the previous cycle wrote is skipped, which stops
   * that feedback loop without skipping a rerun that left the coverage unchanged.
   *
   * @param {string[]} lcovPaths Absolute paths to lcov files.
   *
   * @private
   */
  private async report(lcovPaths: string[]): Promise<void> {
    const content: string = await this.readLcov(lcovPaths)
    if (content === this.ownLcovOutput) {
      return
    }

    const records: Lcov.FileRecord[] = lcovParser.parse(content)
    const coverageMap: CoverageMap = coverageMapFactory.create(
      [...records, ...this.findUnloadedFiles(records)],
      this.workingDirectory,
    )
    this.reportWriter.write(coverageMap, this.plan.reporters)
    this.lastCoverageMap = coverageMap
    this.options.onReport?.(coverageMap)
    this.openHtmlPageOnce()

    const written: string = await this.readLcov(lcovPaths)
    this.ownLcovOutput = written === content ? undefined : written
  }

  /**
   * The source files that match the `all` globs and have no record of their own.
   *
   * @param {Lcov.FileRecord[]} records The records from the lcov files.
   *
   * @private
   */
  private findUnloadedFiles(records: Lcov.FileRecord[]): Lcov.FileRecord[] {
    if (this.plan.all.length === 0) {
      return []
    }

    const loadedPaths: Set<string> = new Set<string>(
      records.map((record: Lcov.FileRecord): string => resolve(this.workingDirectory, record.path)),
    )

    return unloadedFileScanner.scan(
      this.plan.all,
      this.plan.ignoredPaths,
      this.workingDirectory,
      loadedPaths,
    )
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
   * Read the lcov files as one text.
   *
   * @param {string[]} lcovPaths Absolute paths to lcov files.
   *
   * @private
   */
  private async readLcov(lcovPaths: string[]): Promise<string> {
    const contents: string[] = await Promise.all(
      lcovPaths.map((lcovPath: string): Promise<string> => Bun.file(lcovPath).text()),
    )

    return contents.join('\n')
  }
}
