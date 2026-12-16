import type { CoverageSummary, Totals } from 'istanbul-lib-coverage'
import { ReportBase, type ContentWriter, type Context, type ReportNode } from 'istanbul-lib-report'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

type Options = {
  file?: unknown
  compare?: unknown
  notes?: string[]
  workingDirectory?: string
}

// The percentage per metric of an earlier run, as the json-summary reporter writes it.
type BaseTotals = Partial<Record<keyof CoverageSummary['data'], { pct?: unknown }>>

const DEFAULT_FILE: string = 'coverage.md'

const TABLE_HEADER: string[] = [
  '| File | Statements | Branches | Functions | Lines | Uncovered lines |',
  '| --- | ---: | ---: | ---: | ---: | --- |',
]

export default class MarkdownReporter extends ReportBase {
  private readonly file: string
  private readonly compare: string | undefined
  private readonly notes: string[]
  private readonly workingDirectory: string
  private writer: ContentWriter | undefined = undefined

  /**
   * Create the reporter. The flat summarizer gives one row per file, without directory rows.
   *
   * @param {Options} options `file`: name of the markdown file, `coverage.md` by default.
   * `compare`: a `coverage-summary.json` of an earlier run to show the difference with.
   *
   * @public
   */
  public constructor(options: Options) {
    super({ summarizer: 'flat' })
    this.file = typeof options.file === 'string' ? options.file : DEFAULT_FILE
    this.compare = typeof options.compare === 'string' ? options.compare : undefined
    this.notes = options.notes ?? []
    this.workingDirectory = options.workingDirectory ?? process.cwd()
  }

  /**
   * Write the heading, the table header and the row for all files.
   *
   * @param {ReportNode} root The root of the coverage tree.
   * @param {Context} context The report context.
   *
   * @public
   */
  public onStart(root: ReportNode, context: Context): void {
    this.writer = context.writer.writeFile(this.file)
    this.writer.println('## Coverage')
    this.writer.println('')
    for (const note of this.notes) {
      this.writer.println(note)
      this.writer.println('')
    }
    for (const line of TABLE_HEADER) {
      this.writer.println(line)
    }
    this.writer.println(
      this.createRow('**All files**', root.getCoverageSummary(false), '', this.readBaseTotals()),
    )
  }

  /**
   * Write the row of one file.
   *
   * @param {ReportNode} node The node of the file.
   *
   * @public
   */
  public onDetail(node: ReportNode): void {
    this.writer?.println(
      this.createRow(
        node.getQualifiedName().replaceAll('|', '\\|'),
        node.getCoverageSummary(false),
        this.formatUncoveredLines(node.getFileCoverage().getLineCoverage()),
      ),
    )
  }

  /**
   * Close the file.
   *
   * @public
   */
  public onEnd(): void {
    this.writer?.close()
  }

  /**
   * The totals of the run to compare with. A file that cannot be read gives a warning and no
   * differences, so the first run on a branch still writes its report.
   *
   * @private
   */
  private readBaseTotals(): BaseTotals {
    if (this.compare === undefined) {
      return {}
    }

    try {
      const path: string = resolve(this.workingDirectory, this.compare)
      const summary: { total?: BaseTotals } = JSON.parse(readFileSync(path, 'utf8')) as {
        total?: BaseTotals
      }

      return summary.total ?? {}
    } catch {
      process.stderr.write(
        `istanbun: could not read the coverage summary to compare with (${this.compare})\n`,
      )

      return {}
    }
  }

  /**
   * One table row.
   *
   * @param {string} name The text of the first cell.
   * @param {CoverageSummary} summary The coverage of the file or of all files.
   * @param {string} uncoveredLines The text of the last cell.
   * @param {BaseTotals} base The totals of an earlier run, to show the difference with.
   *
   * @private
   */
  private createRow(
    name: string,
    summary: CoverageSummary,
    uncoveredLines: string,
    base: BaseTotals = {},
  ): string {
    const cells: string[] = [
      name,
      this.formatTotals(summary.statements, base.statements?.pct),
      this.formatTotals(summary.branches, base.branches?.pct),
      this.formatTotals(summary.functions, base.functions?.pct),
      this.formatTotals(summary.lines, base.lines?.pct),
      uncoveredLines,
    ]

    return `| ${cells.join(' | ')} |`.replace('|  |', '| |')
  }

  /**
   * A percentage with the counts, or a dash when there is nothing to cover: Istanbul calls
   * that 100%, which reads as full coverage.
   *
   * @param {Totals} totals The totals of one metric.
   * @param {unknown} basePercentage The percentage of an earlier run, when there is one.
   *
   * @private
   */
  private formatTotals(totals: Totals, basePercentage?: unknown): string {
    if (totals.total === 0) {
      return '–'
    }
    if (typeof basePercentage !== 'number') {
      return `${totals.pct}% (${totals.covered}/${totals.total})`
    }

    const difference: number = Math.round((totals.pct - basePercentage) * 100) / 100
    const sign: string = difference > 0 ? '+' : ''
    const change: string = difference === 0 ? '±0' : `${sign}${difference}`

    return `${totals.pct}% (${totals.covered}/${totals.total}, ${change})`
  }

  /**
   * The uncovered lines as ranges, e.g. `4-7, 11`. Like the text reporter, a range runs on over
   * lines that hold no code, so a block with blank lines in it stays one range.
   *
   * @param {Record<number, number>} lineCoverage Hit count per line that holds code.
   *
   * @private
   */
  private formatUncoveredLines(lineCoverage: Record<number, number>): string {
    const ranges: [number, number][] = []
    let isInRange: boolean = false
    for (const [line, hits] of Object.entries(lineCoverage)) {
      const last: [number, number] | undefined = ranges.at(-1)
      if (hits > 0) {
        isInRange = false
        continue
      }
      if (isInRange === true && last !== undefined) {
        last[1] = Number(line)
        continue
      }
      ranges.push([Number(line), Number(line)])
      isInRange = true
    }

    return ranges
      .map(([first, last]: [number, number]): string =>
        first === last ? String(first) : `${first}-${last}`,
      )
      .join(', ')
  }
}
