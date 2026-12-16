import IstanbunError from '@/Errors/IstanbunError'
import type { CoverageMap } from 'istanbul-lib-coverage'
import { resolve } from 'node:path'

type PatchCoverage = {
  covered: number
  total: number
}

type ChangedLines = Map<string, number[]>

// Git puts a tab after a file name that holds a space.
const FILE_HEADER: RegExp = /^\+\+\+ b\/(.+?)\t?$/
const HUNK_HEADER: RegExp = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/

export default class PatchCoverageCalculator {
  /**
   * The patch coverage as one line of text.
   *
   * @param {CoverageMap} coverageMap The coverage of this run.
   * @param {string} reference The git reference the working tree is compared with.
   * @param {string} workingDirectory Absolute working directory.
   *
   * @throws {IstanbunError} GIT_DIFF_FAILED
   *
   * @public
   */
  public describe(coverageMap: CoverageMap, reference: string, workingDirectory: string): string {
    const patch: PatchCoverage = this.calculate(coverageMap, reference, workingDirectory)
    if (patch.total === 0) {
      return `Patch coverage: no changed lines with code since ${reference}`
    }
    const percentage: number = Math.floor((patch.covered / patch.total) * 10000) / 100

    return `Patch coverage: ${percentage}% (${patch.covered}/${patch.total} changed lines since ${reference})`
  }

  /**
   * Count the changed lines that hold code, and how many of them a test ran.
   *
   * @param {CoverageMap} coverageMap The coverage of this run.
   * @param {string} reference The git reference the working tree is compared with.
   * @param {string} workingDirectory Absolute working directory.
   *
   * @throws {IstanbunError} GIT_DIFF_FAILED
   *
   * @public
   */
  public calculate(
    coverageMap: CoverageMap,
    reference: string,
    workingDirectory: string,
  ): PatchCoverage {
    const covered: Set<string> = new Set<string>(coverageMap.files())
    const patch: PatchCoverage = { covered: 0, total: 0 }
    for (const [path, lines] of this.readChangedLines(reference, workingDirectory)) {
      if (covered.has(path) === false) {
        continue
      }

      const lineCoverage: Record<number, number> = coverageMap
        .fileCoverageFor(path)
        .getLineCoverage()
      for (const line of lines) {
        const hits: number | undefined = lineCoverage[line]
        patch.total += hits === undefined ? 0 : 1
        patch.covered += hits !== undefined && hits > 0 ? 1 : 0
      }
    }

    return patch
  }

  /**
   * The lines added or changed in the working tree since the point where it left the reference,
   * per absolute file path.
   *
   * @param {string} reference The git reference, such as `origin/main`.
   * @param {string} workingDirectory Absolute working directory.
   *
   * @throws {IstanbunError} GIT_DIFF_FAILED
   *
   * @public
   */
  // shortcut: files git does not track yet are not in a diff, so a new file counts once it is
  // added; read `git ls-files --others` too when local runs need them.
  public readChangedLines(reference: string, workingDirectory: string): ChangedLines {
    const changedLines: ChangedLines = new Map<string, number[]>()
    let lines: number[] = []
    let linesLeftInHunk: number = 0
    for (const text of this.readDiff(reference, workingDirectory).split('\n')) {
      if (linesLeftInHunk > 0) {
        // "\ No newline at end of file" is not a line of the hunk.
        linesLeftInHunk -= text.startsWith('\\') ? 0 : 1
        continue
      }

      if (text.startsWith('+++ ') === true) {
        // shortcut: git quotes a path with a quote or a backslash in it, and that header is not
        // read: its lines are dropped, not added to the file before it. Unquote it when needed.
        lines = []
        const file: string | undefined = FILE_HEADER.exec(text)?.[1]
        if (file !== undefined) {
          changedLines.set(resolve(workingDirectory, file), lines)
        }
        continue
      }

      const hunk: RegExpExecArray | null = HUNK_HEADER.exec(text)
      if (hunk !== null) {
        const added: number = Number(hunk[3] ?? 1)
        for (let offset: number = 0; offset < added; offset++) {
          lines.push(Number(hunk[2]) + offset)
        }
        linesLeftInHunk = Number(hunk[1] ?? 1) + added
      }
    }

    return changedLines
  }

  /**
   * Run `git diff` without context lines, with paths relative to the working directory.
   *
   * @param {string} reference The git reference.
   * @param {string} workingDirectory Absolute working directory.
   *
   * @throws {IstanbunError} GIT_DIFF_FAILED
   *
   * @private
   */
  private readDiff(reference: string, workingDirectory: string): string {
    const command: string[] = [
      'git',
      '-c',
      'core.quotePath=false',
      'diff',
      '--unified=0',
      '--no-color',
      '--no-ext-diff',
      '--relative',
      '--src-prefix=a/',
      '--dst-prefix=b/',
      '--merge-base',
      // A reference that starts with a dash must not be read as an option.
      '--end-of-options',
      reference,
    ]

    try {
      const result: Bun.SyncSubprocess<'pipe', 'pipe'> = Bun.spawnSync(command, {
        cwd: workingDirectory,
        stdout: 'pipe',
        stderr: 'pipe',
      })
      if (result.exitCode === 0) {
        return result.stdout.toString()
      }

      throw new Error(result.stderr.toString().trim().split('\n')[0])
    } catch (error) {
      const reason: string = error instanceof Error ? error.message : String(error)

      throw new IstanbunError(
        'GIT_DIFF_FAILED',
        `Could not read the changes since "${reference}": ${reason}`,
        'Use a reference git knows, such as origin/main, and fetch its history (fetch-depth: 0 in GitHub Actions).',
      )
    }
  }
}

export const patchCoverageCalculator: PatchCoverageCalculator = new PatchCoverageCalculator()
