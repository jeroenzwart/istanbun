import { coverageMapFactory } from '@/Coverage/CoverageMapFactory'
import IstanbunError from '@/Errors/IstanbunError'
import { lcovParser } from '@/Lcov/LcovParser'
import IstanbulReportWriter from '@/Report/IstanbulReportWriter'
import { FIXTURES_DIRECTORY, readLcovFixture } from '#test/helpers/Fixtures'
import TemporaryDirectory from '#test/helpers/TemporaryDirectory'
import { afterEach, beforeEach, describe, expect, it, mock, spyOn, type Mock } from 'bun:test'
import type { CoverageMap } from 'istanbul-lib-coverage'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

describe('@/Report/IstanbulReportWriter', (): void => {
  let directory: TemporaryDirectory

  beforeEach((): void => {
    directory = TemporaryDirectory.create()
  })

  afterEach((): void => {
    mock.restore()
    directory.remove()
  })

  /**
   * Coverage map of the bun.lcov fixture.
   */
  function createCoverageMap(): CoverageMap {
    return coverageMapFactory.create(lcovParser.parse(readLcovFixture('bun.lcov')), '/project')
  }

  /**
   * Call the function and return what it threw.
   *
   * @param {() => void} action The function to call.
   */
  function catchError(action: () => void): IstanbunError {
    try {
      action()
    } catch (error) {
      return error as IstanbunError
    }

    throw new Error('EXPECTED_AN_ERROR')
  }

  it('should accept known reporter names', (): void => {
    // Arrange
    const writer: IstanbulReportWriter = IstanbulReportWriter.create(
      directory.path,
      {},
      directory.path,
    )

    // Act
    const validate: () => void = (): void => writer.validate(['json', 'cobertura', 'html'])

    // Assert
    expect(validate).not.toThrow()
  })

  it('should throw UNKNOWN_REPORTER with the valid names as hint', (): void => {
    // Arrange
    const writer: IstanbulReportWriter = IstanbulReportWriter.create(
      directory.path,
      {},
      directory.path,
    )

    // Act
    const caught: IstanbunError = catchError((): void => writer.validate(['json', 'nope']))

    // Assert
    expect(caught).toBeInstanceOf(IstanbunError)
    expect(caught.code).toBe('UNKNOWN_REPORTER')
    expect(caught.message).toBe('Unknown reporter "nope"')
    expect(caught.hint).toContain('text-summary')
  })

  it('should write every reporter into the output directory', (): void => {
    // Arrange
    const writer: IstanbulReportWriter = IstanbulReportWriter.create(
      directory.path,
      {},
      directory.path,
    )

    // Act
    writer.write(createCoverageMap(), ['json', 'cobertura'])

    // Assert
    const json: Record<string, unknown> = JSON.parse(
      readFileSync(join(directory.path, 'coverage-final.json'), 'utf8'),
    )
    expect(Object.keys(json)).toEqual(['/project/src/math.ts'])
    expect(existsSync(join(directory.path, 'cobertura-coverage.xml'))).toBe(true)
  })

  it('should pass the options of a reporter to that reporter', (): void => {
    // Arrange
    const writer: IstanbulReportWriter = IstanbulReportWriter.create(
      directory.path,
      { json: { file: 'custom.json' } },
      directory.path,
    )

    // Act
    writer.write(createCoverageMap(), ['json'])

    // Assert
    expect(existsSync(join(directory.path, 'custom.json'))).toBe(true)
    expect(existsSync(join(directory.path, 'coverage-final.json'))).toBe(false)
  })

  it('should load a custom reporter by a path relative to the working directory', (): void => {
    // Arrange
    const writer: IstanbulReportWriter = IstanbulReportWriter.create(
      directory.path,
      { './reporters/MarkerReporter.ts': { file: 'lines.txt' } },
      FIXTURES_DIRECTORY,
    )

    // Act
    writer.write(createCoverageMap(), ['./reporters/MarkerReporter.ts'])

    // Assert
    expect(readFileSync(join(directory.path, 'lines.txt'), 'utf8')).toBe('9')
  })

  it('should throw INVALID_REPORTER for a module without a reporter class', (): void => {
    // Arrange
    const writer: IstanbulReportWriter = IstanbulReportWriter.create(
      directory.path,
      {},
      FIXTURES_DIRECTORY,
    )

    // Act
    const caught: IstanbunError = catchError((): void =>
      writer.validate(['./reporters/NotAReporter.ts']),
    )

    // Assert
    expect(caught.code).toBe('INVALID_REPORTER')
  })

  it('should throw INVALID_REPORTER for a class without an execute method', (): void => {
    // Arrange
    const writer: IstanbulReportWriter = IstanbulReportWriter.create(
      directory.path,
      {},
      FIXTURES_DIRECTORY,
    )

    // Act
    const caught: IstanbunError = catchError((): void =>
      writer.validate(['./reporters/NotAReporterClass.ts']),
    )

    // Assert
    expect(caught.code).toBe('INVALID_REPORTER')
  })

  it.each<[string, [number, number]]>([
    ['high', [10, 20]],
    ['low', [98, 99]],
  ])(
    'should rate the coverage as %s with the watermarks %p',
    (rating: string, watermark: [number, number]): void => {
      // Arrange
      const writer: IstanbulReportWriter = IstanbulReportWriter.create(
        directory.path,
        {},
        directory.path,
        { statements: watermark },
      )

      // Act
      writer.write(createCoverageMap(), ['html'])

      // Assert
      expect(readFileSync(join(directory.path, 'index.html'), 'utf8')).toContain(
        `status-line ${rating}`,
      )
    },
  )

  it('should write a markdown table with the uncovered lines', (): void => {
    // Arrange
    const writer: IstanbulReportWriter = IstanbulReportWriter.create(
      directory.path,
      { markdown: { file: 'summary.md' } },
      directory.path,
    )

    // Act
    writer.write(createCoverageMap(), ['markdown'])

    // Assert
    expect(readFileSync(join(directory.path, 'summary.md'), 'utf8')).toBe(
      [
        '## Coverage',
        '',
        '| File | Statements | Branches | Functions | Lines | Uncovered lines |',
        '| --- | ---: | ---: | ---: | ---: | --- |',
        '| **All files** | 44.44% (4/9) | – | 50% (1/2) | 44.44% (4/9) | |',
        '| math.ts | 44.44% (4/9) | – | 50% (1/2) | 44.44% (4/9) | 4-7, 11 |',
        '',
      ].join('\n'),
    )
  })

  it('should show the notes and the difference with an earlier run in the markdown', (): void => {
    // Arrange: branches have nothing to cover, so they show no difference.
    directory.write(
      'base.json',
      JSON.stringify({
        total: {
          lines: { pct: 44.44 },
          functions: { pct: 62.5 },
          branches: { pct: 80 },
          statements: { pct: 40 },
        },
      }),
    )
    const writer: IstanbulReportWriter = IstanbulReportWriter.create(
      directory.path,
      { markdown: { compare: 'base.json' } },
      directory.path,
    )

    // Act
    writer.write(createCoverageMap(), ['markdown'], ['Patch coverage: 50% (1/2 changed lines)'])

    // Assert
    expect(
      readFileSync(join(directory.path, 'coverage.md'), 'utf8').split('\n').slice(2, 7),
    ).toEqual([
      'Patch coverage: 50% (1/2 changed lines)',
      '',
      '| File | Statements | Branches | Functions | Lines | Uncovered lines |',
      '| --- | ---: | ---: | ---: | ---: | --- |',
      '| **All files** | 44.44% (4/9, +4.44) | – | 50% (1/2, -12.5) | 44.44% (4/9, ±0) | |',
    ])
  })

  it('should warn and write the markdown when the run to compare with is missing', (): void => {
    // Arrange
    const stderr: Mock<typeof process.stderr.write> = spyOn(
      process.stderr,
      'write',
    ).mockReturnValue(true)
    const writer: IstanbulReportWriter = IstanbulReportWriter.create(
      directory.path,
      { markdown: { compare: 'missing.json' } },
      directory.path,
    )

    // Act
    writer.write(createCoverageMap(), ['markdown'])

    // Assert
    expect(stderr).toHaveBeenCalledWith(
      'istanbun: could not read the coverage summary to compare with (missing.json)\n',
    )
    expect(readFileSync(join(directory.path, 'coverage.md'), 'utf8')).toContain(
      '| **All files** | 44.44% (4/9) | – | 50% (1/2) | 44.44% (4/9) | |',
    )
  })
})
