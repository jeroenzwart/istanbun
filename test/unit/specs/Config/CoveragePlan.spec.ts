import type { Bunfig } from '@@types/Istanbun'
import CoveragePlan from '@/Config/CoveragePlan'
import IstanbunError from '@/Errors/IstanbunError'
import { describe, expect, it } from 'bun:test'

const EMPTY_BUNFIG: Bunfig.Config = { test: {}, istanbun: {} }

describe('@/Config/CoveragePlan', (): void => {
  it('should fall back to the text reporter and the coverage directory', (): void => {
    // Act
    const plan: CoveragePlan = CoveragePlan.create(EMPTY_BUNFIG, {})

    // Assert
    expect(plan.reporters).toEqual(['text'])
    expect(plan.outputDirectory).toBe('coverage')
    expect(plan.lcovDirectory).toBeUndefined()
    expect(plan.bunTestFlags).toEqual(['--coverage', '--coverage-reporter=lcov'])
  })

  it('should prefer the options over [istanbun] over [test].coverageDir', (): void => {
    // Arrange
    const bunfig: Bunfig.Config = {
      test: { coverageDir: 'bun-coverage' },
      istanbun: { reporters: ['html'], outputDir: 'istanbun-coverage' },
    }

    // Act
    const fromOptions: CoveragePlan = CoveragePlan.create(bunfig, {
      reporters: ['json'],
      outputDirectory: 'cli-coverage',
    })
    const fromIstanbunTable: CoveragePlan = CoveragePlan.create(bunfig, {})
    const fromTestTable: CoveragePlan = CoveragePlan.create(
      { test: { coverageDir: 'bun-coverage' }, istanbun: {} },
      {},
    )

    // Assert
    expect(fromOptions.reporters).toEqual(['json'])
    expect(fromOptions.outputDirectory).toBe('cli-coverage')
    expect(fromIstanbunTable.reporters).toEqual(['html'])
    expect(fromIstanbunTable.outputDirectory).toBe('istanbun-coverage')
    expect(fromTestTable.outputDirectory).toBe('bun-coverage')
  })

  it('should read lcov from [test].coverageDir because it overrides --coverage-dir', (): void => {
    // Act
    const plan: CoveragePlan = CoveragePlan.create(
      { test: { coverageDir: 'bun-coverage' }, istanbun: {} },
      { outputDirectory: 'cli-coverage' },
    )

    // Assert
    expect(plan.lcovDirectory).toBe('bun-coverage')
  })

  it('should only pass --coverage when bunfig already includes lcov', (): void => {
    // Act
    const plan: CoveragePlan = CoveragePlan.create(
      { test: { coverageReporter: ['text', 'lcov'] }, istanbun: {} },
      {},
    )

    // Assert
    expect(plan.bunTestFlags).toEqual(['--coverage'])
  })

  it('should throw LCOV_REPORTER_NOT_CONFIGURED when bunfig pins reporters without lcov', (): void => {
    // Arrange
    const bunfig: Bunfig.Config = { test: { coverageReporter: ['text'] }, istanbun: {} }

    // Act
    const create: () => CoveragePlan = (): CoveragePlan => CoveragePlan.create(bunfig, {})

    // Assert
    expect(create).toThrow(IstanbunError)
    expect(create).toThrow('without "lcov"')
  })

  it('should accept bunfig reporters without lcov when converting an lcov file', (): void => {
    // Act
    const plan: CoveragePlan = CoveragePlan.create(
      { test: { coverageReporter: ['text'] }, istanbun: {} },
      { lcovPath: 'lcov.info' },
    )

    // Assert
    expect(plan.bunTestFlags).toEqual(['--coverage'])
  })

  it.each([['--coverage-dir=mine'], ['--coverage-dir']])(
    'should throw COVERAGE_DIRECTORY_ARGUMENT when bun test gets %s',
    (argument: string): void => {
      // Act
      const create: () => CoveragePlan = (): CoveragePlan =>
        CoveragePlan.create(EMPTY_BUNFIG, { bunTestArguments: ['--bail', argument, 'mine'] })

      // Assert
      expect(create).toThrow(IstanbunError)
      expect(create).toThrow('--coverage-dir')
    },
  )

  it.each<[string, unknown]>([
    ['lines', 0.9],
    ['lines', '90'],
    ['functons', 90],
  ])(
    'should reject the threshold %s = %p from bunfig.toml',
    (metric: string, value: unknown): void => {
      // Arrange
      const bunfig: Bunfig.Config = {
        test: {},
        istanbun: { thresholds: { [metric]: value } as Bunfig.IstanbunSection['thresholds'] },
      }

      // Act & Assert
      expect((): CoveragePlan => CoveragePlan.create(bunfig, {})).toThrow(
        `Threshold ${metric} = ${JSON.stringify(value)} is not a percentage for a metric`,
      )
    },
  )

  it('should accept thresholds from 1 to 100, zero and the hint switch', (): void => {
    expect(
      CoveragePlan.create(EMPTY_BUNFIG, { thresholds: { lines: 90, branches: 0, hint: true } })
        .thresholds,
    ).toEqual({ lines: 90, branches: 0, hint: true })
  })

  it('should throw INVALID_REPORTER_LIST for an empty reporter list', (): void => {
    expect((): CoveragePlan => CoveragePlan.create(EMPTY_BUNFIG, { reporters: [] })).toThrow(
      'At least one reporter is required',
    )
  })

  it('should prefer the reporter options from the options over [istanbun]', (): void => {
    // Arrange
    const bunfig: Bunfig.Config = {
      test: {},
      istanbun: { reporterOptions: { html: { skipFull: true } } },
    }

    // Act
    const fromOptions: CoveragePlan = CoveragePlan.create(bunfig, {
      reporterOptions: { text: { maxCols: 80 } },
    })
    const fromIstanbunTable: CoveragePlan = CoveragePlan.create(bunfig, {})
    const fromDefault: CoveragePlan = CoveragePlan.create(EMPTY_BUNFIG, {})

    // Assert
    expect(fromOptions.reporterOptions).toEqual({ text: { maxCols: 80 } })
    expect(fromIstanbunTable.reporterOptions).toEqual({ html: { skipFull: true } })
    expect(fromDefault.reporterOptions).toEqual({})
  })

  it('should prefer the watermarks from the options over [istanbun]', (): void => {
    // Arrange
    const bunfig: Bunfig.Config = { test: {}, istanbun: { watermarks: { lines: [60, 90] } } }

    // Act
    const fromOptions: CoveragePlan = CoveragePlan.create(bunfig, {
      watermarks: { lines: [70, 95] },
    })
    const fromIstanbunTable: CoveragePlan = CoveragePlan.create(bunfig, {})
    const fromDefault: CoveragePlan = CoveragePlan.create(EMPTY_BUNFIG, {})

    // Assert
    expect(fromOptions.watermarks).toEqual({ lines: [70, 95] })
    expect(fromIstanbunTable.watermarks).toEqual({ lines: [60, 90] })
    expect(fromDefault.watermarks).toEqual({})
  })

  it('should take the globs for unloaded files from the options, then [istanbun]', (): void => {
    // Arrange
    const bunfig: Bunfig.Config = {
      test: { coveragePathIgnorePatterns: ['**/*.gen.ts'] },
      istanbun: { all: ['src/**/*.ts'] },
    }

    // Act
    const fromOptions: CoveragePlan = CoveragePlan.create(bunfig, { all: ['lib/**/*.ts'] })
    const fromIstanbunTable: CoveragePlan = CoveragePlan.create(bunfig, {})
    const fromDefault: CoveragePlan = CoveragePlan.create(EMPTY_BUNFIG, {})

    // Assert
    expect(fromOptions.all).toEqual(['lib/**/*.ts'])
    expect(fromIstanbunTable.all).toEqual(['src/**/*.ts'])
    expect(fromIstanbunTable.ignoredPaths).toEqual(['**/*.gen.ts'])
    expect(fromDefault.all).toEqual([])
    expect(fromDefault.ignoredPaths).toEqual([])
  })
})
