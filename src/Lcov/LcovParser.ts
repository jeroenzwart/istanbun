import type { Lcov } from '@@types/Istanbun'
import IstanbunError from '@/Errors/IstanbunError'

export default class LcovParser {
  private readonly functionsWithHits: WeakSet<Lcov.FunctionRecord> =
    new WeakSet<Lcov.FunctionRecord>()

  /**
   * Parse lcov text into one record per source file.
   *
   * @param {string} content The lcov file content.
   *
   * @throws {IstanbunError} INVALID_LCOV when a DA, FN, FNDA or BRDA line is malformed.
   *
   * @public
   */
  public parse(content: string): Lcov.FileRecord[] {
    const records: Lcov.FileRecord[] = []
    let current: Lcov.FileRecord | undefined = undefined

    for (const rawLine of content.split('\n')) {
      const line: string = rawLine.trim()

      if (line.startsWith('SF:')) {
        current = this.createRecord(line.slice(3))
        continue
      }

      if (line === 'end_of_record') {
        if (current !== undefined) {
          records.push(current)
        }
        current = undefined
        continue
      }

      if (current !== undefined) {
        this.applyLine(current, line)
      }
    }

    return records
  }

  /**
   * Create an empty record for a source file.
   *
   * @param {string} path The path as written in the SF line.
   *
   * @private
   */
  private createRecord(path: string): Lcov.FileRecord {
    return { path, lines: new Map<number, number>(), functions: [], branches: [] }
  }

  /**
   * Apply one key:value line to the current record. Unknown keys are ignored.
   *
   * @param {Lcov.FileRecord} record The record being built.
   * @param {string} line The trimmed lcov line.
   *
   * @private
   */
  private applyLine(record: Lcov.FileRecord, line: string): void {
    const separator: number = line.indexOf(':')
    if (separator === -1) {
      return
    }

    const key: string = line.slice(0, separator)
    const value: string = line.slice(separator + 1)

    if (key === 'DA') {
      this.applyLineHits(record, value)

      return
    }

    if (key === 'FN') {
      this.applyFunction(record, value)

      return
    }

    if (key === 'FNDA') {
      this.applyFunctionHits(record, value)

      return
    }

    if (key === 'BRDA') {
      this.applyBranch(record, value)

      return
    }

    if (key === 'FNF' || key === 'FNH') {
      this.applyFunctionTotal(record, key, value)
    }
  }

  /**
   * FNF:<functions found> and FNH:<functions hit>.
   *
   * @param {Lcov.FileRecord} record The record being built.
   * @param {'FNF' | 'FNH'} key Which of the two totals the line holds.
   * @param {string} value The part after the key.
   *
   * @private
   */
  private applyFunctionTotal(record: Lcov.FileRecord, key: 'FNF' | 'FNH', value: string): void {
    const count: number = this.parseInteger(value, `${key}:${value}`)
    const totals: Lcov.FunctionTotals = record.functionTotals ?? { found: 0, hit: 0 }
    record.functionTotals = key === 'FNF' ? { ...totals, found: count } : { ...totals, hit: count }
  }

  /**
   * DA:<line>,<hits>[,<checksum>]
   *
   * @param {Lcov.FileRecord} record The record being built.
   * @param {string} value The part after "DA:".
   *
   * @private
   */
  private applyLineHits(record: Lcov.FileRecord, value: string): void {
    const parts: string[] = value.split(',')
    const line: number = this.parseInteger(parts[0], `DA:${value}`)
    const hits: number = this.parseInteger(parts[1], `DA:${value}`)

    record.lines.set(line, hits)
  }

  /**
   * FN:<line>,<name> (lcov 1.x) or FN:<start>,<end>,<name> (lcov 2.x).
   *
   * @param {Lcov.FileRecord} record The record being built.
   * @param {string} value The part after "FN:".
   *
   * @throws {IstanbunError} INVALID_LCOV when the name is missing.
   *
   * @private
   */
  private applyFunction(record: Lcov.FileRecord, value: string): void {
    const parts: string[] = value.split(',')
    const line: number = this.parseInteger(parts[0], `FN:${value}`)
    const name: string | undefined = parts[parts.length - 1]
    if (name === undefined || parts.length < 2) {
      throw new IstanbunError('INVALID_LCOV', `Malformed lcov line "FN:${value}"`)
    }

    record.functions.push({ name, line, hits: 0 })
  }

  /**
   * FNDA:<hits>,<name>. Functions that share a name (two classes with a constructor) get their
   * hits in file order; a further FNDA for the same function adds up. Creates the function when
   * FN was not seen first.
   *
   * @param {Lcov.FileRecord} record The record being built.
   * @param {string} value The part after "FNDA:".
   *
   * @throws {IstanbunError} INVALID_LCOV when the name is missing.
   *
   * @private
   */
  private applyFunctionHits(record: Lcov.FileRecord, value: string): void {
    const parts: string[] = value.split(',')
    const hits: number = this.parseInteger(parts[0], `FNDA:${value}`)
    const name: string | undefined = parts[1]
    if (name === undefined) {
      throw new IstanbunError('INVALID_LCOV', `Malformed lcov line "FNDA:${value}"`)
    }

    const sameName: Lcov.FunctionRecord[] = record.functions.filter(
      (candidate: Lcov.FunctionRecord): boolean => candidate.name === name,
    )
    const target: Lcov.FunctionRecord =
      sameName.find(
        (candidate: Lcov.FunctionRecord): boolean =>
          this.functionsWithHits.has(candidate) === false,
      ) ??
      sameName.at(-1) ??
      this.addFunction(record, name)
    target.hits += hits
    this.functionsWithHits.add(target)
  }

  /**
   * Add a function that has no FN line, so its line is unknown.
   *
   * @param {Lcov.FileRecord} record The record being built.
   * @param {string} name The function name.
   *
   * @private
   */
  private addFunction(record: Lcov.FileRecord, name: string): Lcov.FunctionRecord {
    const created: Lcov.FunctionRecord = { name, line: 0, hits: 0 }
    record.functions.push(created)

    return created
  }

  /**
   * BRDA:<line>,<block>,<branch>,<taken>, where taken is "-" when the block never ran.
   *
   * @param {Lcov.FileRecord} record The record being built.
   * @param {string} value The part after "BRDA:".
   *
   * @private
   */
  private applyBranch(record: Lcov.FileRecord, value: string): void {
    const parts: string[] = value.split(',')
    const line: number = this.parseInteger(parts[0], `BRDA:${value}`)
    const block: number = this.parseInteger(parts[1], `BRDA:${value}`)
    const branch: number = this.parseInteger(parts[2], `BRDA:${value}`)
    const hits: number = parts[3] === '-' ? 0 : this.parseInteger(parts[3], `BRDA:${value}`)

    record.branches.push({ line, block, branch, hits })
  }

  /**
   * Parse a non-negative integer field. Number.parseInt would accept "12abc" and "-1".
   *
   * @param {string | undefined} field The raw field.
   * @param {string} context The full line, for the error message.
   *
   * @throws {IstanbunError} INVALID_LCOV when the field is missing or not a number.
   *
   * @private
   */
  private parseInteger(field: string | undefined, context: string): number {
    if (field === undefined || /^\d+$/.test(field) === false) {
      throw new IstanbunError('INVALID_LCOV', `Malformed lcov line "${context}"`)
    }

    return Number(field)
  }
}

export const lcovParser: LcovParser = new LcovParser()
