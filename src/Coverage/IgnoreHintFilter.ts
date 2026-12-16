import type { Lcov } from '@@types/Istanbun'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const IGNORE_FILE: RegExp = /\/[*/]\s*istanbul ignore file\b/
// The patterns of c8: a hint on its own line counts for the lines after it, a hint after code
// for its own line only.
const NEXT_LINES: RegExp = /^\W*\/\* [cv]8 ignore next(?: (\d+))?/
const SAME_LINE: RegExp = /\/\* [cv]8 ignore next/
const RANGE: RegExp = /\/\* [cv]8 ignore (start|stop)/

export default class IgnoreHintFilter {
  /**
   * Leave out what the source files mark as not to be covered: a file with
   * `istanbul ignore file`, and the lines of `c8 ignore next` and `c8 ignore start`/`stop`.
   * The hints work on lines, as in c8.
   *
   * @param {Lcov.FileRecord[]} records The records of the source files.
   * @param {string} workingDirectory Directory the record paths are relative to.
   *
   * @public
   */
  public apply(records: Lcov.FileRecord[], workingDirectory: string): Lcov.FileRecord[] {
    return records.flatMap((record: Lcov.FileRecord): Lcov.FileRecord[] => {
      const path: string = resolve(workingDirectory, record.path)
      const source: string = existsSync(path) === true ? readFileSync(path, 'utf8') : ''
      if (source.includes(' ignore ') === false) {
        return [record]
      }
      if (IGNORE_FILE.test(source) === true) {
        return []
      }

      return [{ ...record, lines: this.removeIgnoredLines(record.lines, source) }]
    })
  }

  /**
   * The line hits without the lines a hint covers.
   *
   * @param {Map<number, number>} lineHits Hit count per line number.
   * @param {string} source The content of the source file.
   *
   * @private
   */
  private removeIgnoredLines(lineHits: Map<number, number>, source: string): Map<number, number> {
    const kept: Map<number, number> = new Map<number, number>(lineHits)
    let linesToIgnore: number = 0
    let isInRange: boolean = false
    source.split('\n').forEach((text: string, index: number): void => {
      const range: string | undefined = RANGE.exec(text)?.[1]
      const next: RegExpExecArray | null = NEXT_LINES.exec(text)
      const hasHint: boolean = range !== undefined || SAME_LINE.test(text) === true
      if (linesToIgnore > 0 || isInRange === true || hasHint === true) {
        kept.delete(index + 1)
      }

      linesToIgnore = Math.max(linesToIgnore - 1, 0)
      if (next !== null) {
        linesToIgnore = Number(next[1] ?? 1)
      }
      if (range !== undefined) {
        isInRange = range === 'start'
        linesToIgnore = 0
      }
    })

    return kept
  }
}

export const ignoreHintFilter: IgnoreHintFilter = new IgnoreHintFilter()
