// The page each html-producing reporter writes, relative to the output directory.
// shortcut: ignores a `subdir` reporter option, read it here when someone combines it with --open.
const HTML_ENTRY_POINTS: Record<string, string> = {
  'html': 'index.html',
  'html-spa': 'index.html',
  'lcov': 'lcov-report/index.html',
}

export default class ReportOpener {
  /**
   * The html page of the first reporter that writes one, relative to the output directory.
   *
   * @param {string[]} reporters The reporter names of this run.
   *
   * @public
   */
  public findEntryPoint(reporters: string[]): string | undefined {
    const reporter: string | undefined = reporters.find((name: string): boolean =>
      Object.hasOwn(HTML_ENTRY_POINTS, name),
    )

    return reporter === undefined ? undefined : HTML_ENTRY_POINTS[reporter]
  }

  /**
   * Open the page with the default application. Not being able to open it (no desktop, as in
   * CI) is reported on stderr and does not fail the run.
   *
   * @param {string} path Absolute path of the html page.
   *
   * @public
   */
  public open(path: string): void {
    try {
      Bun.spawn(this.createCommand(path), { stdio: ['ignore', 'ignore', 'ignore'] })
    } catch (error) {
      const message: string = error instanceof Error ? error.message : String(error)
      process.stderr.write(`istanbun: could not open ${path} (${message})\n`)
    }
  }

  /**
   * The command that opens a file on this platform.
   *
   * @param {string} path Absolute path of the html page.
   *
   * @private
   */
  private createCommand(path: string): string[] {
    if (process.platform === 'darwin') {
      return ['open', path]
    }
    if (process.platform === 'win32') {
      return ['cmd', '/c', 'start', '', path]
    }

    return ['xdg-open', path]
  }
}

export const reportOpener: ReportOpener = new ReportOpener()
