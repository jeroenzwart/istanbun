import type { Bunfig, Istanbun } from '@@types/Istanbun'
import IstanbunError from '@/Errors/IstanbunError'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

type Table = Record<string, unknown>

export default class BunfigReader {
  /**
   * Read the coverage-related parts of bunfig.toml. A missing file yields empty sections.
   *
   * @param {string} workingDirectory Directory that contains bunfig.toml.
   *
   * @throws {IstanbunError} INVALID_BUNFIG when the file exists but cannot be parsed.
   *
   * @public
   */
  public read(workingDirectory: string): Bunfig.Config {
    const path: string = join(workingDirectory, 'bunfig.toml')
    if (existsSync(path) === false) {
      return { test: {}, istanbun: {} }
    }

    const parsed: Table = this.parse(readFileSync(path, 'utf8'), path)
    const test: Table = this.readTable(parsed, 'test')
    const istanbun: Table = this.readTable(parsed, 'istanbun')

    return {
      test: {
        coverageReporter: this.readStringList(test, 'coverageReporter'),
        coverageDir: this.readString(test, 'coverageDir'),
        coveragePathIgnorePatterns: this.readStringList(test, 'coveragePathIgnorePatterns'),
      },
      istanbun: {
        reporters: this.readStringList(istanbun, 'reporters'),
        outputDir: this.readString(istanbun, 'outputDir'),
        reporterOptions: this.readReporterOptions(istanbun),
        watermarks: this.readWatermarks(istanbun),
        all: this.readStringList(istanbun, 'all'),
        include: this.readStringList(istanbun, 'include'),
        thresholds: this.readThresholds(istanbun),
      },
    }
  }

  /**
   * Parse TOML with Bun's built-in parser.
   *
   * @param {string} content The file content.
   * @param {string} path The file path, for the error message.
   *
   * @throws {IstanbunError} INVALID_BUNFIG
   *
   * @private
   */
  private parse(content: string, path: string): Table {
    try {
      return Bun.TOML.parse(content) as Table
    } catch (error) {
      const reason: string = error instanceof Error ? error.message : String(error)

      throw new IstanbunError('INVALID_BUNFIG', `Could not parse ${path}: ${reason}`)
    }
  }

  /**
   * Read a table; anything that is not an object yields an empty table.
   *
   * @param {Table} parsed The parsed document.
   * @param {string} key The table name.
   *
   * @private
   */
  private readTable(parsed: Table, key: string): Table {
    const value: unknown = parsed[key]
    if (typeof value !== 'object' || value === null) {
      return {}
    }

    return value as Table
  }

  /**
   * Read `[istanbun.reporterOptions.<reporter>]` tables; entries that are not tables are ignored.
   *
   * @param {Table} istanbun The [istanbun] table.
   *
   * @private
   */
  private readReporterOptions(istanbun: Table): Istanbun.ReporterOptions | undefined {
    if (istanbun.reporterOptions === undefined) {
      return undefined
    }

    const reporterOptions: Istanbun.ReporterOptions = {}
    for (const [reporter, value] of Object.entries(this.readTable(istanbun, 'reporterOptions'))) {
      if (typeof value === 'object' && value !== null && Array.isArray(value) === false) {
        reporterOptions[reporter] = value as Table
      }
    }

    return reporterOptions
  }

  /**
   * Read `[istanbun.watermarks]`; entries that are not a pair of numbers are ignored.
   *
   * @param {Table} istanbun The [istanbun] table.
   *
   * @private
   */
  private readWatermarks(istanbun: Table): Istanbun.Watermarks | undefined {
    if (istanbun.watermarks === undefined) {
      return undefined
    }

    const watermarks: Record<string, [number, number]> = {}
    for (const [metric, value] of Object.entries(this.readTable(istanbun, 'watermarks'))) {
      if (this.isNumberPair(value) === true) {
        watermarks[metric] = value
      }
    }

    return watermarks
  }

  /**
   * Read `[istanbun.thresholds]`: a number per metric and the `hint` switch; other entries are ignored.
   *
   * @param {Table} istanbun The [istanbun] table.
   *
   * @private
   */
  private readThresholds(istanbun: Table): Istanbun.Thresholds | undefined {
    if (istanbun.thresholds === undefined) {
      return undefined
    }

    const table: Table = this.readTable(istanbun, 'thresholds')
    const thresholds: Record<string, number> = {}
    for (const [metric, value] of Object.entries(table)) {
      if (typeof value === 'number') {
        thresholds[metric] = value
      }
    }

    return { ...thresholds, hint: table.hint === true }
  }

  /**
   * Whether the value is a list of exactly two numbers.
   *
   * @param {unknown} value The value to check.
   *
   * @private
   */
  private isNumberPair(value: unknown): value is [number, number] {
    return (
      Array.isArray(value) &&
      value.length === 2 &&
      value.every((item: unknown): boolean => typeof item === 'number')
    )
  }

  /**
   * Read a string value; other types yield undefined.
   *
   * @param {Table} table The table to read from.
   * @param {string} key The key.
   *
   * @private
   */
  private readString(table: Table, key: string): string | undefined {
    const value: unknown = table[key]

    return typeof value === 'string' ? value : undefined
  }

  /**
   * Bun accepts both `"lcov"` and `["lcov"]`, so a bare string becomes a one-element list.
   *
   * @param {Table} table The table to read from.
   * @param {string} key The key.
   *
   * @private
   */
  private readStringList(table: Table, key: string): string[] | undefined {
    const value: unknown = table[key]
    if (typeof value === 'string') {
      return [value]
    }
    if (Array.isArray(value) === false) {
      return undefined
    }

    return (value as unknown[]).filter((item: unknown): item is string => typeof item === 'string')
  }
}

export const bunfigReader: BunfigReader = new BunfigReader()
