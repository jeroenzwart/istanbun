import type { IstanbunErrorCode } from '@@types/Istanbun'
import CoveragePlan from '@/Config/CoveragePlan'
import CoverageCollector from '@/Coverage/CoverageCollector'
import IstanbunError from '@/Errors/IstanbunError'
import { readLcovFixture } from '#test/helpers/Fixtures'
import TemporaryDirectory from '#test/helpers/TemporaryDirectory'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import type { CoverageMap } from 'istanbul-lib-coverage'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

describe('@/Coverage/CoverageCollector', (): void => {
  let directory: TemporaryDirectory

  /**
   * Create a collector for the temporary directory.
   *
   * @param {string[]} include The `include` globs.
   * @param {string[]} all The `all` globs.
   */
  function createCollector(include: string[] = [], all: string[] = []): CoverageCollector {
    const plan: CoveragePlan = CoveragePlan.create(
      { test: {}, istanbun: {} },
      { include, all, lcovPath: 'lcov.info' },
    )

    return CoverageCollector.create(plan, directory.path)
  }

  beforeEach((): void => {
    directory = TemporaryDirectory.create()
  })

  afterEach((): void => {
    directory.remove()
  })

  it('should merge an Istanbul json file with an lcov file', (): void => {
    // Arrange
    const path: string = join(directory.path, 'src/other.ts')
    const json: string = JSON.stringify({
      [path]: {
        path,
        statementMap: { 0: { start: { line: 1, column: 0 }, end: { line: 1, column: 9 } } },
        fnMap: {},
        branchMap: {},
        s: { 0: 5 },
        f: {},
        b: {},
      },
    })

    // Act
    const coverageMap: CoverageMap = createCollector().collect(
      [join(directory.path, 'lcov.info'), join(directory.path, 'coverage-final.json')],
      [readLcovFixture('bun.lcov'), json],
    )

    // Assert
    expect(coverageMap.files()).toEqual([join(directory.path, 'src/math.ts'), path])
    expect(coverageMap.fileCoverageFor(path).getLineCoverage()).toEqual({ 1: 5 })
  })

  it('should not add a file from a json file as a file no test loaded', (): void => {
    // Arrange: the source holds two lines with code, the json covers one statement.
    const path: string = directory.write('other.ts', 'export const one = 1\nexport const two = 2\n')
    const json: string = JSON.stringify({
      [path]: {
        path,
        statementMap: { 0: { start: { line: 1, column: 7 }, end: { line: 1, column: 20 } } },
        fnMap: {},
        branchMap: {},
        s: { 0: 5 },
        f: {},
        b: {},
      },
    })

    // Act
    const coverageMap: CoverageMap = createCollector([], ['*.ts']).collect(
      [join(directory.path, 'coverage-final.json')],
      [json],
    )

    // Assert
    expect(coverageMap.fileCoverageFor(path).toSummary().statements).toMatchObject({
      total: 1,
      covered: 1,
    })
  })

  it.each(['not json', '{"total":{"lines":{"pct":80}}}'])(
    'should reject the json content %p',
    (content: string): void => {
      // Act
      let code: IstanbunErrorCode | undefined = undefined
      try {
        createCollector().collect([join(directory.path, 'coverage-summary.json')], [content])
      } catch (error) {
        code = error instanceof IstanbunError ? error.code : undefined
      }

      // Assert
      expect(code).toBe('INVALID_COVERAGE_JSON')
    },
  )

  it('should keep only the files that match an include glob', (): void => {
    // Act
    const coverageMap: CoverageMap = createCollector(['src/**/*.ts']).collect(
      [join(directory.path, 'a.info'), join(directory.path, 'b.info')],
      [readLcovFixture('bun.lcov'), 'SF:build/math.js\nDA:1,1\nend_of_record\n'],
    )

    // Assert
    expect(coverageMap.files()).toEqual([join(directory.path, 'src/math.ts')])
  })

  it('should resolve the paths of an lcov file against the package that wrote it', (): void => {
    // Arrange: only package a holds src/math.ts; package b has no such file.
    mkdirSync(join(directory.path, 'packages/a/src'), { recursive: true })
    mkdirSync(join(directory.path, 'packages/a/coverage'))
    mkdirSync(join(directory.path, 'packages/b/coverage'), { recursive: true })
    directory.write('packages/a/package.json', '{}')
    directory.write('packages/b/package.json', '{}')
    directory.write('packages/a/src/math.ts', 'export const one: number = 1\n')

    // Act
    const coverageMap: CoverageMap = createCollector().collect(
      [
        join(directory.path, 'packages/a/coverage/lcov.info'),
        join(directory.path, 'packages/b/coverage/lcov.info'),
      ],
      [readLcovFixture('bun.lcov'), 'SF:src/other.ts\nDA:1,1\nend_of_record\n'],
    )

    // Assert
    expect(coverageMap.files()).toEqual([
      join(directory.path, 'packages/a/src/math.ts'),
      join(directory.path, 'src/other.ts'),
    ])
  })

  it('should leave out the lines a source marks as ignored', (): void => {
    // Arrange
    mkdirSync(join(directory.path, 'src'))
    directory.write(
      'src/math.ts',
      ['one', 'two', 'three', '/* c8 ignore start */', ...Array<string>(7).fill('ignored')].join(
        '\n',
      ),
    )

    // Act
    const coverageMap: CoverageMap = createCollector().collect(
      [join(directory.path, 'lcov.info')],
      [readLcovFixture('bun.lcov')],
    )

    // Assert
    expect(
      coverageMap.fileCoverageFor(join(directory.path, 'src/math.ts')).getLineCoverage(),
    ).toEqual({ 1: 16, 2: 19, 3: 17 })
  })
})
