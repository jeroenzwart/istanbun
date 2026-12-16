import type { CoverageMap } from 'istanbul-lib-coverage'

export namespace Istanbun {
  export type Options = {
    /** istanbul-reports reporter names; falls back to bunfig `[istanbun].reporters`, then `['text']`. */
    reporters?: string[]
    /** Directory for file-based reporters; falls back to `[istanbun].outputDir`, `[test].coverageDir`, `coverage`. */
    outputDirectory?: string
    /** Options per reporter name, e.g. `{ html: { skipFull: true } }`; falls back to `[istanbun.reporterOptions]`. */
    reporterOptions?: ReporterOptions
    /** Low and high percentage per metric for the colours in the reports, e.g. `{ lines: [60, 90] }`; falls back to `[istanbun.watermarks]`. */
    watermarks?: Watermarks
    /** Globs of the source files to report at 0% when no test loaded them; falls back to `[istanbun].all`. */
    all?: string[]
    /** Globs of the source files the report is limited to; falls back to `[istanbun].include`. */
    include?: string[]
    /** Minimum percentage per metric for all files together, e.g. `{ lines: 90 }`; falls back to `[istanbun.thresholds]`. */
    thresholds?: Thresholds
    /** Git reference, e.g. `origin/main`: also report the coverage of the lines changed since then. */
    changedSince?: string
    /** Open the html report when the reports are written; needs the `html`, `html-spa` or `lcov` reporter. */
    open?: boolean
    /** Arguments passed through to `bun test`. */
    bunTestArguments?: string[]
    /** Convert these lcov or Istanbul json files (merged into one report) instead of running `bun test`. */
    lcovPath?: string | string[]
    /** Run `bun test --watch` and regenerate reports after every rerun. */
    watch?: boolean
    /** Defaults to `process.cwd()`. */
    workingDirectory?: string
    /** Called after every report cycle (once normally, per rerun in watch mode). */
    onReport?: ReportListener
  }

  export type Result = {
    exitCode: number
    coverageMap: CoverageMap
  }

  export type ReporterOptions = Record<string, Record<string, unknown>>

  export type Metric = 'statements' | 'functions' | 'branches' | 'lines'

  export type Watermarks = Partial<Record<Metric, [number, number]>>

  /** `hint`: tell when the coverage allows a higher threshold. */
  export type Thresholds = Partial<Record<Metric, number>> & { hint?: boolean }

  export type ReportListener = (coverageMap: CoverageMap) => void

  export type LcovListener = (lcovPath: string) => Promise<void>
}

export namespace Lcov {
  export type FileRecord = {
    path: string
    lines: Map<number, number>
    functions: FunctionRecord[]
    branches: BranchRecord[]
    /** FNF and FNH: Bun writes these counts, but no record per function. */
    functionTotals?: FunctionTotals
  }

  export type FunctionTotals = {
    found: number
    hit: number
  }

  export type FunctionRecord = {
    name: string
    line: number
    hits: number
  }

  export type BranchRecord = {
    line: number
    block: number
    branch: number
    hits: number
  }
}

export namespace Bunfig {
  export type Config = {
    test: TestSection
    istanbun: IstanbunSection
  }

  export type TestSection = {
    coverageReporter?: string[]
    coverageDir?: string
    coveragePathIgnorePatterns?: string[]
  }

  export type IstanbunSection = {
    reporters?: string[]
    outputDir?: string
    reporterOptions?: Istanbun.ReporterOptions
    watermarks?: Istanbun.Watermarks
    all?: string[]
    include?: string[]
    thresholds?: Istanbun.Thresholds
  }
}

export namespace Cli {
  export type Arguments = {
    values: {
      'reporter'?: string[]
      'output-dir'?: string
      'lcov'?: string[]
      'all'?: string[]
      'include'?: string[]
      'changed-since'?: string
      'open'?: boolean
      'watch'?: boolean
      'help'?: boolean
    }
    bunTestArguments: string[]
  }
}

export type IstanbunErrorCode =
  | 'COVERAGE_DIRECTORY_ARGUMENT'
  | 'GIT_DIFF_FAILED'
  | 'INVALID_BUNFIG'
  | 'INVALID_COVERAGE_JSON'
  | 'INVALID_LCOV'
  | 'INVALID_REPORTER'
  | 'INVALID_REPORTER_LIST'
  | 'INVALID_THRESHOLD'
  | 'LCOV_FILE_NOT_FOUND'
  | 'LCOV_REPORTER_NOT_CONFIGURED'
  | 'OPEN_WITHOUT_HTML_REPORT'
  | 'UNKNOWN_REPORTER'
  | 'WATCH_WITH_LCOV_FILE'
