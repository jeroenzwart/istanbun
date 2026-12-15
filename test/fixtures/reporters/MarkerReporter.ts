import { ReportBase, type Context, type ReportNode } from 'istanbul-lib-report'

// Writes the number of lines in the report to a file, so tests can see the reporter ran.
export default class MarkerReporter extends ReportBase {
  private readonly file: string

  public constructor(options: { file?: string }) {
    super()
    this.file = options.file ?? 'marker.txt'
  }

  public onStart(root: ReportNode, context: Context): void {
    const writer = context.writer.writeFile(this.file)
    writer.write(String(root.getCoverageSummary(false).lines.total))
    writer.close()
  }
}
