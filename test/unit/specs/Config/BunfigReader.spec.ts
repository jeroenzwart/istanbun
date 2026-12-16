import type { Bunfig } from '@@types/Istanbun'
import BunfigReader from '@/Config/BunfigReader'
import IstanbunError from '@/Errors/IstanbunError'
import TemporaryDirectory from '#test/helpers/TemporaryDirectory'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'

describe('@/Config/BunfigReader', (): void => {
  const reader: BunfigReader = new BunfigReader()
  let directory: TemporaryDirectory

  beforeEach((): void => {
    directory = TemporaryDirectory.create()
  })

  afterEach((): void => {
    directory.remove()
  })

  it('should return empty sections when there is no bunfig.toml', (): void => {
    expect(reader.read(directory.path)).toEqual({ test: {}, istanbun: {} })
  })

  it('should read the coverage settings and the [istanbun] table', (): void => {
    // Arrange
    directory.write(
      'bunfig.toml',
      [
        '[test]',
        'coverageReporter = ["text", "lcov"]',
        'coverageDir = "reports"',
        'preload = ["./setup.ts"]',
        '',
        '[istanbun]',
        'reporters = ["html"]',
        'outputDir = "out"',
      ].join('\n'),
    )

    // Act
    const config: Bunfig.Config = reader.read(directory.path)

    // Assert
    expect(config).toEqual({
      test: { coverageReporter: ['text', 'lcov'], coverageDir: 'reports' },
      istanbun: { reporters: ['html'], outputDir: 'out' },
    })
  })

  it('should read the include globs and the thresholds', (): void => {
    // Arrange
    directory.write(
      'bunfig.toml',
      [
        '[istanbun]',
        'include = "src/**/*.ts"',
        '',
        '[istanbun.thresholds]',
        'lines = 90',
        'functions = "many"',
        'hint = true',
      ].join('\n'),
    )

    // Act & Assert
    expect(reader.read(directory.path).istanbun).toEqual({
      include: ['src/**/*.ts'],
      thresholds: { lines: 90, hint: true },
    })
  })

  it('should wrap a bare string reporter into a list', (): void => {
    // Arrange
    directory.write('bunfig.toml', '[test]\ncoverageReporter = "lcov"\n')

    // Act
    const config: Bunfig.Config = reader.read(directory.path)

    // Assert
    expect(config.test.coverageReporter).toEqual(['lcov'])
  })

  it('should ignore values of the wrong type', (): void => {
    // Arrange
    directory.write('bunfig.toml', 'test = 1\n[istanbun]\nreporters = ["html", 2]\noutputDir = 3\n')

    // Act
    const config: Bunfig.Config = reader.read(directory.path)

    // Assert
    expect(config).toEqual({
      test: { coverageReporter: undefined, coverageDir: undefined },
      istanbun: { reporters: ['html'], outputDir: undefined },
    })
  })

  it('should throw INVALID_BUNFIG for a file that is not TOML', (): void => {
    // Arrange
    directory.write('bunfig.toml', '[test\n')

    // Act
    const read: () => Bunfig.Config = (): Bunfig.Config => reader.read(directory.path)

    // Assert
    expect(read).toThrow(IstanbunError)
    expect(read).toThrow('Could not parse')
  })

  it('should read the reporter options tables and ignore other values', (): void => {
    // Arrange
    directory.write(
      'bunfig.toml',
      [
        '[istanbun.reporterOptions]',
        'json = "not a table"',
        '',
        '[istanbun.reporterOptions.html]',
        'skipFull = true',
      ].join('\n'),
    )

    // Act
    const config: Bunfig.Config = reader.read(directory.path)

    // Assert
    expect(config.istanbun.reporterOptions).toEqual({ html: { skipFull: true } })
  })

  it('should read the watermarks and drop entries that are not two numbers', (): void => {
    // Arrange
    directory.write(
      'bunfig.toml',
      '[istanbun.watermarks]\nlines = [60, 90]\nstatements = [60]\nfunctions = "high"\n',
    )

    // Act
    const config: Bunfig.Config = reader.read(directory.path)

    // Assert
    expect(config.istanbun.watermarks).toEqual({ lines: [60, 90] })
  })

  it('should read the globs for unloaded files and the paths Bun ignores', (): void => {
    // Arrange
    directory.write(
      'bunfig.toml',
      '[test]\ncoveragePathIgnorePatterns = "**/*.gen.ts"\n\n[istanbun]\nall = ["src/**/*.ts"]\n',
    )

    // Act
    const config: Bunfig.Config = reader.read(directory.path)

    // Assert
    expect(config.test.coveragePathIgnorePatterns).toEqual(['**/*.gen.ts'])
    expect(config.istanbun.all).toEqual(['src/**/*.ts'])
  })
})
