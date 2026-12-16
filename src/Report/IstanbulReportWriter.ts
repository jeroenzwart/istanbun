import type { Istanbun } from '@@types/Istanbun'
import IstanbunError from '@/Errors/IstanbunError'
import MarkdownReporter from '@/Report/MarkdownReporter'
import type { CoverageMap } from 'istanbul-lib-coverage'
import { createContext, type Context } from 'istanbul-lib-report'
import { create as createReport, type ReportType } from 'istanbul-reports'

type Report = ReturnType<typeof createReport>

type ReporterConstructor = new (options: Record<string, unknown>) => Report

const BUILT_IN_REPORTERS: string[] = [
  'clover',
  'cobertura',
  'html',
  'html-spa',
  'json',
  'json-summary',
  'lcov',
  'lcovonly',
  'teamcity',
  'text',
  'text-lcov',
  'text-summary',
]

// Reporters istanbun adds to the ones istanbul-reports ships.
const OWN_REPORTERS: Record<string, ReporterConstructor> = {
  markdown: MarkdownReporter,
}

export default class IstanbulReportWriter {
  private readonly outputDirectory: string
  private readonly reporterOptions: Istanbun.ReporterOptions
  private readonly workingDirectory: string
  private readonly watermarks: Istanbun.Watermarks

  /**
   * Create a writer for the given output directory.
   *
   * @param {string} outputDirectory Absolute directory for file-based reporters.
   * @param {Istanbun.ReporterOptions} reporterOptions Options per reporter name.
   * @param {string} workingDirectory Directory custom reporter modules are resolved from.
   * @param {Istanbun.Watermarks} watermarks Low and high percentage per metric.
   *
   * @public
   */
  public static create(
    outputDirectory: string,
    reporterOptions: Istanbun.ReporterOptions,
    workingDirectory: string,
    watermarks: Istanbun.Watermarks = {},
  ): IstanbulReportWriter {
    return new IstanbulReportWriter(outputDirectory, reporterOptions, workingDirectory, watermarks)
  }

  /**
   * Store the output directory, the reporter options, the working directory and the watermarks.
   *
   * @param {string} outputDirectory Absolute directory for file-based reporters.
   * @param {Istanbun.ReporterOptions} reporterOptions Options per reporter name.
   * @param {string} workingDirectory Directory custom reporter modules are resolved from.
   * @param {Istanbun.Watermarks} watermarks Low and high percentage per metric.
   *
   * @public
   */
  public constructor(
    outputDirectory: string,
    reporterOptions: Istanbun.ReporterOptions,
    workingDirectory: string,
    watermarks: Istanbun.Watermarks,
  ) {
    this.outputDirectory = outputDirectory
    this.reporterOptions = reporterOptions
    this.workingDirectory = workingDirectory
    this.watermarks = watermarks
  }

  /**
   * Check that every reporter can be instantiated, before any tests run.
   *
   * @param {string[]} reporters Built-in reporter names, package names or module paths.
   *
   * @throws {IstanbunError} UNKNOWN_REPORTER naming the first reporter that cannot be found.
   * @throws {IstanbunError} INVALID_REPORTER when a module does not export a reporter class.
   *
   * @public
   */
  public validate(reporters: string[]): void {
    for (const reporter of reporters) {
      this.instantiate(reporter)
    }
  }

  /**
   * Run every reporter against the coverage map.
   *
   * @param {CoverageMap} coverageMap The coverage to report.
   * @param {string[]} reporters Built-in reporter names, package names or module paths.
   * @param {string[]} notes Lines for istanbun's own reporters to show with the coverage.
   *
   * @public
   */
  public write(coverageMap: CoverageMap, reporters: string[], notes: string[] = []): void {
    const context: Context = createContext({
      dir: this.outputDirectory,
      coverageMap,
      defaultSummarizer: 'nested',
      // A copy: Istanbul writes its defaults into the object it is given.
      watermarks: { ...this.watermarks },
    })

    for (const reporter of reporters) {
      this.instantiate(reporter, notes).execute(context)
    }
  }

  /**
   * Create a reporter of istanbul-reports or of istanbun, or load any other name as a module.
   *
   * @param {string} reporter The reporter name, package name or module path.
   * @param {string[]} notes Lines for istanbun's own reporters to show with the coverage.
   *
   * @throws {IstanbunError} UNKNOWN_REPORTER, INVALID_REPORTER
   *
   * @private
   */
  private instantiate(reporter: string, notes: string[] = []): Report {
    const options: Record<string, unknown> = this.reporterOptions[reporter] ?? {}
    if (BUILT_IN_REPORTERS.includes(reporter)) {
      return createReport(reporter as ReportType, options)
    }

    const OwnReporter: ReporterConstructor | undefined = OWN_REPORTERS[reporter]
    if (OwnReporter !== undefined) {
      return new OwnReporter({ ...options, notes, workingDirectory: this.workingDirectory })
    }

    const Reporter: ReporterConstructor = this.loadReporter(reporter)
    const report: Report = new Reporter(options)
    if (typeof report.execute !== 'function') {
      throw this.createInvalidReporterError(reporter)
    }

    return report
  }

  /**
   * Load a reporter class exported as `module.exports` or as the default export.
   *
   * @param {string} reporter The package name or module path.
   *
   * @throws {IstanbunError} UNKNOWN_REPORTER, INVALID_REPORTER
   *
   * @private
   */
  private loadReporter(reporter: string): ReporterConstructor {
    // Bun provides require in ESM and CJS; import.meta would break the CJS build.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const loaded: unknown = require(this.resolveReporter(reporter))
    const exported: unknown =
      typeof loaded === 'function' ? loaded : (loaded as { default?: unknown }).default
    if (typeof exported !== 'function') {
      throw this.createInvalidReporterError(reporter)
    }

    return exported as ReporterConstructor
  }

  /**
   * The error for a module that loads but is not a reporter.
   *
   * @param {string} reporter The package name or module path.
   *
   * @private
   */
  private createInvalidReporterError(reporter: string): IstanbunError {
    return new IstanbunError(
      'INVALID_REPORTER',
      `Reporter "${reporter}" does not export a reporter class`,
      'Export a class that extends ReportBase from istanbul-lib-report as the default export.',
    )
  }

  /**
   * Resolve a package name or a relative path from the working directory.
   *
   * @param {string} reporter The package name or module path.
   *
   * @throws {IstanbunError} UNKNOWN_REPORTER
   *
   * @private
   */
  private resolveReporter(reporter: string): string {
    try {
      return Bun.resolveSync(reporter, this.workingDirectory)
    } catch {
      throw new IstanbunError(
        'UNKNOWN_REPORTER',
        `Unknown reporter "${reporter}"`,
        `Use a built-in reporter (${[...BUILT_IN_REPORTERS, ...Object.keys(OWN_REPORTERS)].sort().join(', ')}), an installed package or a path to a reporter module.`,
      )
    }
  }
}
