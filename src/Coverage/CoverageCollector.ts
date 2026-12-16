import type { Lcov } from '@@types/Istanbun'
import type CoveragePlan from '@/Config/CoveragePlan'
import { coverageMapFactory } from '@/Coverage/CoverageMapFactory'
import { unloadedFileScanner } from '@/Coverage/UnloadedFileScanner'
import { lcovParser } from '@/Lcov/LcovParser'
import type { CoverageMap } from 'istanbul-lib-coverage'
import { resolve } from 'node:path'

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
   * Build one coverage map from the content of lcov files. The map merges records of the same
   * source file and adds the files no test loaded.
   *
   * @param {string[]} contents The content of each lcov file.
   *
   * @throws {IstanbunError} INVALID_LCOV
   *
   * @public
   */
  public collect(contents: string[]): CoverageMap {
    const records: Lcov.FileRecord[] = contents.flatMap((content: string): Lcov.FileRecord[] =>
      lcovParser.parse(content),
    )

    return coverageMapFactory.create(
      [...records, ...this.findUnloadedFiles(records)],
      this.workingDirectory,
    )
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
}
