import type { Lcov } from '@@types/Istanbun'
import IgnoreHintFilter from '@/Coverage/IgnoreHintFilter'
import TemporaryDirectory from '#test/helpers/TemporaryDirectory'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'

/**
 * A record with one uncovered line for every line of the source.
 *
 * @param {string} path The path of the source file.
 * @param {number} lineCount The number of lines.
 */
function createRecord(path: string, lineCount: number): Lcov.FileRecord {
  const lines: Map<number, number> = new Map<number, number>()
  for (let line: number = 1; line <= lineCount; line++) {
    lines.set(line, 0)
  }

  return { path, lines, functions: [], branches: [] }
}

describe('@/Coverage/IgnoreHintFilter', (): void => {
  const filter: IgnoreHintFilter = new IgnoreHintFilter()
  let directory: TemporaryDirectory

  /**
   * Write a source file and return the line numbers the filter keeps.
   *
   * @param {string[]} source The lines of the source file.
   */
  function keptLines(source: string[]): number[] {
    directory.write('source.ts', source.join('\n'))
    const records: Lcov.FileRecord[] = filter.apply(
      [createRecord('source.ts', source.length)],
      directory.path,
    )

    return [...(records[0]?.lines.keys() ?? [])]
  }

  beforeEach((): void => {
    directory = TemporaryDirectory.create()
  })

  afterEach((): void => {
    directory.remove()
  })

  it('should keep the records of sources without hints and of missing sources', (): void => {
    // Arrange
    directory.write('plain.ts', 'export const answer: number = 42 // do not ignore this\n')
    const records: Lcov.FileRecord[] = [createRecord('plain.ts', 1), createRecord('gone.ts', 1)]

    // Act & Assert
    expect(filter.apply(records, directory.path)).toEqual(records)
  })

  it('should leave out a file marked with istanbul ignore file', (): void => {
    // Arrange
    directory.write('source.ts', '/* istanbul ignore file */\nexport const answer: number = 42\n')

    // Act & Assert
    expect(filter.apply([createRecord('source.ts', 2)], directory.path)).toEqual([])
  })

  it('should leave out the lines after a c8 ignore next hint', (): void => {
    expect(
      keptLines([
        'const one = 1',
        '/* c8 ignore next */',
        'const two = 2',
        'const three = 3',
        '  /* c8 ignore next 2 */',
        'const five = 5',
        'const six = 6',
        'const seven = 7',
      ]),
    ).toEqual([1, 4, 8])
  })

  it('should leave out only its own line for a hint after code', (): void => {
    expect(keptLines(['const one = 1 /* c8 ignore next */', 'const two = 2'])).toEqual([2])
  })

  it('should leave out the lines between c8 ignore start and stop', (): void => {
    expect(
      keptLines([
        'const one = 1',
        '/* v8 ignore start */',
        'const three = 3',
        'const four = 4',
        '/* v8 ignore stop */',
        'const six = 6',
      ]),
    ).toEqual([1, 6])
  })
})
