import type { IstanbunErrorCode, Istanbun as IstanbunTypes } from '@@types/Istanbun'
import IstanbunError from '@/Errors/IstanbunError'
import Istanbun from '@/Istanbun'
import { FIXTURE_PROJECT_DIRECTORY, lcovFixturePath } from '#test/helpers/Fixtures'
import TemporaryDirectory from '#test/helpers/TemporaryDirectory'
import { afterEach, beforeEach, describe, expect, it, mock, spyOn, type Mock } from 'bun:test'
import type { CoverageMap, FileCoverage } from 'istanbul-lib-coverage'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

describe('@/Istanbun', (): void => {
  let directory: TemporaryDirectory

  beforeEach((): void => {
    directory = TemporaryDirectory.create()
  })

  afterEach((): void => {
    mock.restore()
    directory.remove()
  })

  it('should convert an existing lcov file and notify the listener', async (): Promise<void> => {
    // Arrange
    const reportedMaps: CoverageMap[] = []
    const istanbun: Istanbun = Istanbun.create({
      workingDirectory: directory.path,
      lcovPath: lcovFixturePath('bun.lcov'),
      reporters: ['json'],
      onReport: (coverageMap: CoverageMap): void => {
        reportedMaps.push(coverageMap)
      },
    })

    // Act
    const result: IstanbunTypes.Result = await istanbun.run()

    // Assert
    expect(result.exitCode).toBe(0)
    expect(result.coverageMap.files()).toEqual([join(directory.path, 'src/math.ts')])
    expect(reportedMaps).toEqual([result.coverageMap])
    expect(existsSync(join(directory.path, 'coverage', 'coverage-final.json'))).toBe(true)
  })

  it('should merge several lcov files into one coverage map', async (): Promise<void> => {
    // Act
    const result: IstanbunTypes.Result = await Istanbun.create({
      workingDirectory: directory.path,
      lcovPath: [lcovFixturePath('bun.lcov'), lcovFixturePath('bun-shard.lcov')],
      reporters: ['json'],
    }).run()

    // Assert
    const math: FileCoverage = result.coverageMap.fileCoverageFor(
      join(directory.path, 'src/math.ts'),
    )
    expect(result.coverageMap.files()).toHaveLength(2)
    expect(math.getLineCoverage()).toMatchObject({ 1: 17, 4: 2, 11: 0, 12: 3 })
  })

  it('should take reporters and the output directory from bunfig.toml', async (): Promise<void> => {
    // Arrange
    directory.write('bunfig.toml', '[istanbun]\nreporters = ["json-summary"]\noutputDir = "out"\n')

    // Act
    await Istanbun.create({
      workingDirectory: directory.path,
      lcovPath: lcovFixturePath('bun.lcov'),
    }).run()

    // Assert
    expect(existsSync(join(directory.path, 'out', 'coverage-summary.json'))).toBe(true)
  })

  it('should run bun test and return its exit code', async (): Promise<void> => {
    // Arrange
    const project: TemporaryDirectory =
      TemporaryDirectory.create().copyFrom(FIXTURE_PROJECT_DIRECTORY)

    // Act
    const result: IstanbunTypes.Result = await Istanbun.create({
      workingDirectory: project.path,
      reporters: ['json'],
    }).run()
    project.remove()

    // Assert
    expect(result.exitCode).toBe(0)
    expect(result.coverageMap.files()).toContain(join(project.path, 'src/calculator.ts'))
  })

  it.each<[IstanbunErrorCode, IstanbunTypes.Options]>([
    ['LCOV_FILE_NOT_FOUND', { lcovPath: 'missing.info', reporters: ['json'] }],
    ['WATCH_WITH_LCOV_FILE', { lcovPath: 'lcov.info', watch: true }],
    ['UNKNOWN_REPORTER', { reporters: ['nope'] }],
    ['OPEN_WITHOUT_HTML_REPORT', { open: true, reporters: ['json'] }],
    ['GIT_DIFF_FAILED', { lcovPath: lcovFixturePath('bun.lcov'), changedSince: 'no-such-branch' }],
  ])(
    'should throw %s',
    async (code: IstanbunErrorCode, options: IstanbunTypes.Options): Promise<void> => {
      // Act
      let caught: unknown = undefined
      try {
        await Istanbun.create({ ...options, workingDirectory: directory.path }).run()
      } catch (error) {
        caught = error
      }

      // Assert
      expect(caught).toBeInstanceOf(IstanbunError)
      expect((caught as IstanbunError).code).toBe(code)
    },
  )

  it('should open the html report once the reports are written', async (): Promise<void> => {
    // Arrange
    const spawn: Mock<typeof Bun.spawn> = spyOn(Bun, 'spawn').mockReturnValue({} as Bun.Subprocess)

    // Act
    await Istanbun.create({
      workingDirectory: directory.path,
      lcovPath: lcovFixturePath('bun.lcov'),
      reporters: ['json', 'html'],
      open: true,
    }).run()

    // Assert
    expect(spawn).toHaveBeenCalledTimes(1)
    expect((spawn.mock.calls[0]?.[0] as string[]).at(-1)).toBe(
      join(directory.path, 'coverage', 'index.html'),
    )
  })

  it('should add the files no test loaded when asked for all files', async (): Promise<void> => {
    // Arrange
    directory.write('untested.ts', 'export const answer: number = 42\n')

    // Act
    const result: IstanbunTypes.Result = await Istanbun.create({
      workingDirectory: directory.path,
      lcovPath: lcovFixturePath('bun.lcov'),
      reporters: ['json'],
      all: ['*.ts'],
    }).run()

    // Assert
    const untested: FileCoverage = result.coverageMap.fileCoverageFor(
      join(directory.path, 'untested.ts'),
    )
    expect(result.coverageMap.files()).toHaveLength(2)
    expect(untested.getLineCoverage()).toEqual({ 1: 0 })
  })

  it('should fail a run whose coverage stays below a threshold', async (): Promise<void> => {
    // Arrange
    const stderr: Mock<typeof process.stderr.write> = spyOn(
      process.stderr,
      'write',
    ).mockReturnValue(true)

    // Act
    const result: IstanbunTypes.Result = await Istanbun.create({
      workingDirectory: directory.path,
      lcovPath: lcovFixturePath('bun.lcov'),
      reporters: ['json'],
      thresholds: { lines: 50, functions: 40, hint: true },
    }).run()

    // Assert
    expect(result.exitCode).toBe(1)
    expect(stderr.mock.calls).toEqual([
      ['istanbun: Coverage for lines (44.44%) does not meet the threshold (50%)\n'],
      ['istanbun: Coverage for functions is 50%: the threshold of 40% can be raised to 50%\n'],
    ])
  })

  it('should pass a run whose coverage meets the thresholds from bunfig.toml', async (): Promise<void> => {
    // Arrange
    directory.write('bunfig.toml', '[istanbun.thresholds]\nlines = 44.44\n')

    // Act
    const result: IstanbunTypes.Result = await Istanbun.create({
      workingDirectory: directory.path,
      lcovPath: lcovFixturePath('bun.lcov'),
      reporters: ['json'],
    }).run()

    // Assert
    expect(result.exitCode).toBe(0)
  })
})
