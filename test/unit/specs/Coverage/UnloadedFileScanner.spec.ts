import type { Lcov } from '@@types/Istanbun'
import UnloadedFileScanner from '@/Coverage/UnloadedFileScanner'
import TemporaryDirectory from '#test/helpers/TemporaryDirectory'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const UNLOADED_SOURCE: string = [
  '// A comment line',
  'export function double(value: number): number {',
  '',
  '  /* a block',
  '     comment */',
  '  return value * 2',
  '}',
  '',
].join('\n')

describe('@/Coverage/UnloadedFileScanner', (): void => {
  const scanner: UnloadedFileScanner = new UnloadedFileScanner()
  let directory: TemporaryDirectory

  /**
   * Scan `**\/*` in the directory and return the paths of the records.
   *
   * @param {string[]} ignoredPaths Globs of paths to leave out.
   * @param {string[]} loadedPaths Absolute paths that already have coverage.
   */
  function scanPaths(ignoredPaths: string[] = [], loadedPaths: string[] = []): string[] {
    return scanner
      .scan(['**/*'], ignoredPaths, directory.path, new Set<string>(loadedPaths))
      .map((record: Lcov.FileRecord): string => record.path)
  }

  beforeEach((): void => {
    directory = TemporaryDirectory.create()
    mkdirSync(join(directory.path, 'src'))
    mkdirSync(join(directory.path, 'node_modules', 'dependency'), { recursive: true })
    directory.write('src/unloaded.ts', UNLOADED_SOURCE)
  })

  afterEach((): void => {
    directory.remove()
  })

  it('should count the lines that hold code as uncovered', (): void => {
    // Act
    const records: Lcov.FileRecord[] = scanner.scan(
      ['src/**/*.ts'],
      [],
      directory.path,
      new Set<string>(),
    )

    // Assert
    expect(records).toEqual([
      {
        path: 'src/unloaded.ts',
        lines: new Map<number, number>([
          [2, 0],
          [6, 0],
        ]),
        functions: [],
        branches: [],
      },
    ])
  })

  it('should leave out files that already have coverage', (): void => {
    expect(scanPaths([], [join(directory.path, 'src/unloaded.ts')])).toEqual([])
  })

  it('should leave out dependencies, other file types and files without code', (): void => {
    // Arrange
    directory.write('node_modules/dependency/index.ts', 'export const a: number = 1\n')
    directory.write('src/data.json', '{}\n')
    directory.write('src/types.ts', 'export type Answer = { value: number }\n')

    // Act and assert
    expect(scanPaths()).toEqual(['src/unloaded.ts'])
  })

  it('should leave out the paths Bun ignores for coverage', (): void => {
    // Arrange
    directory.write('src/generated.gen.ts', 'export const a: number = 1\n')

    // Act and assert
    expect(scanPaths(['**/*.gen.ts'])).toEqual(['src/unloaded.ts'])
  })

  it('should list a file once when several globs match it', (): void => {
    // Act
    const records: Lcov.FileRecord[] = scanner.scan(
      ['src/**/*.ts', '**/unloaded.ts'],
      [],
      directory.path,
      new Set<string>(),
    )

    // Assert
    expect(records).toHaveLength(1)
  })
})
