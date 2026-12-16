import type { CoverageSummary, Totals } from 'istanbul-lib-coverage'
import { ReportBase, type ContentWriter, type Context, type ReportNode } from 'istanbul-lib-report'

type Options = {
  file?: unknown
  notes?: string[]
}

const DEFAULT_FILE: string = 'coverage.md'

const TABLE_HEADER: string[] = [
  '| File | Statements | Branches | Functions | Lines | Uncovered lines |',
  '| --- | ---: | ---: | ---: | ---: | --- |',
]

export default class MarkdownReporter extends ReportBase {
  private readonly file: string
  private readonly notes: string[]
  private writer: ContentWriter | undefined = undefined

  /**
   * Create the reporter. The flat summarizer gives one row per file, without directory rows.
   *
   * @param {Options} options `file`: name of the markdown file, `coverage.md` by default.
   *
   * @public
   */
  public constructor(options: Options) {
    super({ summarizer: 'flat' })
    this.file = typeof options.file === 'string' ? options.file : DEFAULT_FILE
    this.notes = options.notes ?? []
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
    this.writer.println(this.createRow('**All files**', root.getCoverageSummary(false), ''))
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
   * One table row.
   *
   * @param {string} name The text of the first cell.
   * @param {CoverageSummary} summary The coverage of the file or of all files.
   * @param {string} uncoveredLines The text of the last cell.
   *
   * @private
   */
  private createRow(name: string, summary: CoverageSummary, uncoveredLines: string): string {
    const cells: string[] = [
      name,
      this.formatTotals(summary.statements),
      this.formatTotals(summary.branches),
      this.formatTotals(summary.functions),
      this.formatTotals(summary.lines),
      uncoveredLines,
    ]

    return `| ${cells.join(' | ')} |`.replace('|  |', '| |')
  }

  /**
   * A percentage with the counts, or a dash when there is nothing to cover: Istanbul calls
   * that 100%, which reads as full coverage.
   *
   * @param {Totals} totals The totals of one metric.
   *
   * @private
   */
  private formatTotals(totals: Totals): string {
    if (totals.total === 0) {
      return '–'
    }

    return `${totals.pct}% (${totals.covered}/${totals.total})`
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
