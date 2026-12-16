import type { Lcov } from '@@types/Istanbun'
import type CoveragePlan from '@/Config/CoveragePlan'
import { coverageMapFactory } from '@/Coverage/CoverageMapFactory'
import { ignoreHintFilter } from '@/Coverage/IgnoreHintFilter'
import { unloadedFileScanner } from '@/Coverage/UnloadedFileScanner'
import IstanbunError from '@/Errors/IstanbunError'
import { lcovParser } from '@/Lcov/LcovParser'
import { createCoverageMap, type CoverageMap, type CoverageMapData } from 'istanbul-lib-coverage'
import { relative, resolve } from 'node:path'

const JSON_EXTENSION: string = '.json'

export default class CoverageCollector {
  private readonly plan: CoveragePlan
  private readonly workingDirectory: string

  /**
   * Create a collector for one working directory.
   *
   * @param {CoveragePlan} plan The resolved plan.
   * @param {string} workingDirectory Absolute working directory.
   *
   * @public
   */
  public static create(plan: CoveragePlan, workingDirectory: string): CoverageCollector {
    return new CoverageCollector(plan, workingDirectory)
  }

  /**
   * Store the plan and the working directory.
   *
   * @param {CoveragePlan} plan The resolved plan.
   * @param {string} workingDirectory Absolute working directory.
   *
   * @public
   */
  public constructor(plan: CoveragePlan, workingDirectory: string) {
    this.plan = plan
    this.workingDirectory = workingDirectory
  }

  /**
   * Build one coverage map from lcov files and Istanbul json files. The map merges records of
   * the same source file, adds the files no test loaded, leaves out what the sources mark as
   * ignored and keeps the files the `include` globs ask for.
   *
   * @param {string[]} inputPaths Absolute paths of the coverage files.
   * @param {string[]} contents The content of each file, in the same order.
   *
   * @throws {IstanbunError} INVALID_LCOV, INVALID_COVERAGE_JSON
   *
   * @public
   */
  public collect(inputPaths: string[], contents: string[]): CoverageMap {
    const records: Lcov.FileRecord[] = []
    const jsonMaps: CoverageMap[] = []
    inputPaths.forEach((inputPath: string, index: number): void => {
      const content: string = contents[index] as string
      if (inputPath.endsWith(JSON_EXTENSION) === true) {
        jsonMaps.push(this.parseJson(inputPath, content))

        return
      }
      records.push(...lcovParser.parse(content))
    })

    const coverageMap: CoverageMap = coverageMapFactory.create(
      ignoreHintFilter.apply(
        [...records, ...this.findUnloadedFiles(records)],
        this.workingDirectory,
      ),
      this.workingDirectory,
    )
    for (const jsonMap of jsonMaps) {
      coverageMap.merge(jsonMap)
    }
    this.applyInclude(coverageMap)

    return coverageMap
  }

  /**
   * Parse an Istanbul coverage file, as the `json` reporter writes it.
   *
   * @param {string} inputPath The path of the file, for the error message.
   * @param {string} content The content of the file.
   *
   * @throws {IstanbunError} INVALID_COVERAGE_JSON
   *
   * @private
   */
  private parseJson(inputPath: string, content: string): CoverageMap {
    try {
      return createCoverageMap(JSON.parse(content) as CoverageMapData)
    } catch (error) {
      const reason: string = error instanceof Error ? error.message : String(error)

      throw new IstanbunError(
        'INVALID_COVERAGE_JSON',
        `${inputPath} is not an Istanbul coverage file: ${reason}`,
        'Use a coverage-final.json, as the json reporter writes it.',
      )
    }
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
   * Keep the files that match an `include` glob; without globs every file stays.
   *
   * @param {CoverageMap} coverageMap The coverage map to filter in place.
   *
   * @private
   */
  private applyInclude(coverageMap: CoverageMap): void {
    if (this.plan.include.length === 0) {
      return
    }

    const globs: Bun.Glob[] = this.plan.include.map(
      (pattern: string): Bun.Glob => new Bun.Glob(pattern),
    )
    coverageMap.filter((path: string): boolean =>
      globs.some((glob: Bun.Glob): boolean => glob.match(relative(this.workingDirectory, path))),
    )
  }
}
