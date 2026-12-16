import type { IstanbunErrorCode } from '@@types/Istanbun'
import PatchCoverageCalculator from '@/Coverage/PatchCoverageCalculator'
import IstanbunError from '@/Errors/IstanbunError'
import TemporaryDirectory from '#test/helpers/TemporaryDirectory'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { createCoverageMap, type CoverageMap } from 'istanbul-lib-coverage'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

// A contributor who signs commits must not need a key for the commits of this spec.
const GIT_SETTINGS: string[] = [
  '-c',
  'user.name=istanbun',
  '-c',
  'user.email=istanbun@example.com',
  '-c',
  'commit.gpgsign=false',
]

// The Docker images of test:linux and test:alpine have no git.
describe.skipIf(Bun.which('git') === null)('@/Coverage/PatchCoverageCalculator', (): void => {
  const calculator: PatchCoverageCalculator = new PatchCoverageCalculator()
  let directory: TemporaryDirectory

  /**
   * Run git in the temporary directory.
   *
   * @param {string[]} gitArguments The arguments for git.
   */
  function git(...gitArguments: string[]): void {
    const result: Bun.SyncSubprocess<'pipe', 'pipe'> = Bun.spawnSync(
      ['git', ...GIT_SETTINGS, ...gitArguments],
      { cwd: directory.path, stdout: 'pipe', stderr: 'pipe' },
    )
    if (result.exitCode !== 0) {
      throw new Error(result.stderr.toString())
    }
  }

  /**
   * A coverage map with one statement per line of one file.
   *
   * @param {string} fileName The file name inside the temporary directory.
   * @param {Record<number, number>} lineHits Hit count per line number.
   */
  function createMap(fileName: string, lineHits: Record<number, number>): CoverageMap {
    const path: string = join(directory.path, fileName)
    const statementMap: Record<string, object> = {}
    const hits: Record<string, number> = {}
    for (const [line, count] of Object.entries(lineHits)) {
      statementMap[line] = {
        start: { line: Number(line), column: 0 },
        end: { line: Number(line), column: 1 },
      }
      hits[line] = count
    }

    return createCoverageMap({
      [path]: { path, statementMap, fnMap: {}, branchMap: {}, s: hits, f: {}, b: {} },
    } as never)
  }

  beforeEach((): void => {
    directory = TemporaryDirectory.create()
    git('init', '--quiet', '--initial-branch=main')
    directory.write('math file.ts', ['one', 'two', 'three', 'four', ''].join('\n'))
    directory.write('removed.ts', 'gone\n')
    git('add', '.')
    git('commit', '--quiet', '--message=base')
  })

  afterEach((): void => {
    directory.remove()
  })

  it('should read the lines changed since the reference per file', (): void => {
    // Arrange: a committed change, an uncommitted change and a deleted file.
    directory.write('math file.ts', ['one', 'TWO', 'three', 'four', 'five', ''].join('\n'))
    git('commit', '--quiet', '--all', '--message=change')
    directory.write(
      'math file.ts',
      ['one', 'TWO', 'three', '+++ b/fake.ts', 'five', 'six'].join('\n'),
    )
    git('rm', '--quiet', 'removed.ts')

    // Act
    const changedLines: Map<string, number[]> = calculator.readChangedLines(
      'HEAD~1',
      directory.path,
    )

    // Assert
    expect([...changedLines]).toEqual([[join(directory.path, 'math file.ts'), [2, 4, 5, 6]]])
  })

  it('should not add the lines of a file with a quoted name to the file before it', (): void => {
    // Arrange: git writes the name of the second file as "b/we\"ird.ts".
    directory.write('we"ird.ts', 'one\n')
    git('add', '.')
    git('commit', '--quiet', '--message=quoted')
    directory.write('math file.ts', ['ONE', 'two', 'three', 'four', ''].join('\n'))
    directory.write('we"ird.ts', ['one', 'two', 'three', ''].join('\n'))

    // Act
    const changedLines: Map<string, number[]> = calculator.readChangedLines('HEAD', directory.path)

    // Assert
    expect([...changedLines]).toEqual([[join(directory.path, 'math file.ts'), [1]]])
  })

  it('should count the changed lines that hold code and the ones a test ran', (): void => {
    // Arrange: line 3 holds no code, line 9 is not changed.
    directory.write('math file.ts', ['one', 'TWO', '', 'FOUR', ''].join('\n'))
    const coverageMap: CoverageMap = createMap('math file.ts', { 1: 1, 2: 3, 4: 0, 9: 0 })

    // Act & Assert
    expect(calculator.calculate(coverageMap, 'main', directory.path)).toEqual({
      covered: 1,
      total: 2,
    })
    expect(calculator.describe(coverageMap, 'main', directory.path)).toBe(
      'Patch coverage: 50% (1/2 changed lines since main)',
    )
  })

  it('should say so when no changed line holds code', (): void => {
    expect(calculator.describe(createMap('math file.ts', { 1: 1 }), 'main', directory.path)).toBe(
      'Patch coverage: no changed lines with code since main',
    )
  })

  it.each(['no-such-branch', '--output=leaked.txt'])(
    'should fail for the reference %p without running it as an option',
    (reference: string): void => {
      // Act
      let code: IstanbunErrorCode | undefined = undefined
      try {
        calculator.readChangedLines(reference, directory.path)
      } catch (error) {
        code = error instanceof IstanbunError ? error.code : undefined
      }

      // Assert
      expect(code).toBe('GIT_DIFF_FAILED')
      expect(existsSync(join(directory.path, 'leaked.txt'))).toBe(false)
    },
  )
})
