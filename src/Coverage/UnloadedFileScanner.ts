import type { Lcov } from '@@types/Istanbun'
import { readFileSync } from 'node:fs'
import { extname, resolve } from 'node:path'

type Loader = 'ts' | 'tsx' | 'js' | 'jsx'

const LOADERS: Record<string, Loader> = {
  '.ts': 'ts',
  '.mts': 'ts',
  '.cts': 'ts',
  '.tsx': 'tsx',
  '.js': 'js',
  '.mjs': 'js',
  '.cjs': 'js',
  '.jsx': 'jsx',
}

// A line with only closing punctuation holds no statement; Bun does not count it either.
const CLOSING_ONLY: RegExp = /^[\s})\];,]*$/

export default class UnloadedFileScanner {
  /**
   * Find the source files that no test loaded, so Bun wrote no coverage for them, and return
   * them as fully uncovered. Which lines count is an estimate: every line that holds code,
   * because only running a file tells which lines can execute.
   *
   * @param {string[]} patterns Globs of the source files, relative to the working directory.
   * @param {string[]} ignoredPaths Globs Bun leaves out of the coverage.
   * @param {string} workingDirectory Directory the globs and paths are relative to.
   * @param {Set<string>} loadedPaths Absolute paths that already have coverage.
   *
   * @public
   */
  public scan(
    patterns: string[],
    ignoredPaths: string[],
    workingDirectory: string,
    loadedPaths: Set<string>,
  ): Lcov.FileRecord[] {
    const ignored: Bun.Glob[] = ignoredPaths.map(
      (pattern: string): Bun.Glob => new Bun.Glob(pattern),
    )
    const seen: Set<string> = new Set<string>(loadedPaths)
    const records: Lcov.FileRecord[] = []

    for (const path of this.findFiles(patterns, workingDirectory)) {
      const absolutePath: string = resolve(workingDirectory, path)
      if (seen.has(absolutePath) || ignored.some((glob: Bun.Glob): boolean => glob.match(path))) {
        continue
      }
      seen.add(absolutePath)

      const record: Lcov.FileRecord | undefined = this.createRecord(path, absolutePath)
      if (record !== undefined) {
        records.push(record)
      }
    }

    return records
  }

  /**
   * The source files the globs match, without dependencies, in a stable order.
   *
   * @param {string[]} patterns Globs of the source files.
   * @param {string} workingDirectory Directory the globs are relative to.
   *
   * @private
   */
  private findFiles(patterns: string[], workingDirectory: string): string[] {
    return patterns
      .flatMap((pattern: string): string[] => [
        ...new Bun.Glob(pattern).scanSync({ cwd: workingDirectory, onlyFiles: true }),
      ])
      .filter(
        (path: string): boolean =>
          Object.hasOwn(LOADERS, extname(path)) &&
          path.split(/[\\/]/).includes('node_modules') === false,
      )
      .sort()
  }

  /**
   * A record with every code line at zero hits, or undefined for a file without code.
   *
   * @param {string} path Path relative to the working directory.
   * @param {string} absolutePath Absolute path of the file.
   *
   * @private
   */
  private createRecord(path: string, absolutePath: string): Lcov.FileRecord | undefined {
    const content: string = readFileSync(absolutePath, 'utf8')
    const codeLines: number[] = this.findCodeLines(content)
    if (codeLines.length === 0 || this.hasRuntimeCode(content, LOADERS[extname(path)]) === false) {
      return undefined
    }

    return {
      path,
      lines: new Map<number, number>(codeLines.map((line: number): [number, number] => [line, 0])),
      functions: [],
      branches: [],
    }
  }

  /**
   * Whether anything is left after the types are removed. A file with only types is never
   * loaded, so it would stay at 0% forever.
   *
   * @param {string} content The file content.
   * @param {Loader | undefined} loader The loader for the file extension.
   *
   * @private
   */
  private hasRuntimeCode(content: string, loader: Loader | undefined): boolean {
    try {
      return new Bun.Transpiler({ loader }).transformSync(content).trim().length > 0
    } catch {
      // A file that does not parse is still code that no test covers.
      return true
    }
  }

  /**
   * The 1-based numbers of the lines that are not blank, a comment or closing punctuation.
   * shortcut: code after a block comment on the same line is not counted, use a tokenizer when
   * the estimate has to match Bun's own line count.
   *
   * @param {string} content The file content.
   *
   * @private
   */
  private findCodeLines(content: string): number[] {
    const codeLines: number[] = []
    let isInBlockComment: boolean = false

    content.split('\n').forEach((rawLine: string, index: number): void => {
      const line: string = rawLine.trim()
      if (isInBlockComment === true) {
        isInBlockComment = line.includes('*/') === false

        return
      }
      if (line.startsWith('/*')) {
        isInBlockComment = line.includes('*/') === false

        return
      }
      if (line.startsWith('//') || CLOSING_ONLY.test(line)) {
        return
      }
      codeLines.push(index + 1)
    })

    return codeLines
  }
}

export const unloadedFileScanner: UnloadedFileScanner = new UnloadedFileScanner()
