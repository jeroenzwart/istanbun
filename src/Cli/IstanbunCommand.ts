import type { Cli, Istanbun as IstanbunTypes } from '@@types/Istanbun'
import ArgumentParser from '@/Cli/ArgumentParser'
import IstanbunError from '@/Errors/IstanbunError'
import Istanbun from '@/Istanbun'

const USAGE: string = `Usage: istanbun [options] [bun test arguments] [-- <bun test arguments>]

Runs "bun test --coverage" and renders the coverage with Istanbul reporters. Arguments that
are not istanbun options are passed to bun test; everything after -- is passed verbatim.

Options:
  --reporter <name>     reporter name, package or module path, repeatable (default: text, or bunfig)
  --output-dir <path>   directory for file-based reporters (default: coverage, or bunfig)
  --lcov <path>         convert existing lcov or Istanbul json files instead of running bun test, repeatable
  --all <glob>          also report source files no test loaded, at 0%, repeatable; quote the glob
  --include <glob>      limit the report to matching source files, repeatable; quote the glob
  --changed-since <ref> also report the coverage of the lines changed since a git reference
  --open                open the html report when it is written
  --watch               run "bun test --watch" and re-render after every rerun
  --help                show this help

Reporters: clover, cobertura, html, html-spa, json, json-summary, lcov, lcovonly,
markdown, teamcity, text, text-lcov, text-summary, or an installed package or a path to a
module that exports an istanbul-lib-report reporter class.
`

export default class IstanbunCommand {
  private readonly argv: string[]

  /**
   * Create the command for the given arguments (without the executable and script).
   *
   * @param {string[]} argv Command-line arguments.
   *
   * @public
   */
  public static create(argv: string[]): IstanbunCommand {
    return new IstanbunCommand(argv)
  }

  /**
   * Store the command-line arguments.
   *
   * @param {string[]} argv Command-line arguments.
   *
   * @public
   */
  public constructor(argv: string[]) {
    this.argv = argv
  }

  /**
   * Run the command and return the process exit code: bun test's code, 0 for --help/--lcov,
   * 2 for configuration or usage errors.
   *
   * @public
   */
  public async run(): Promise<number> {
    try {
      return await this.execute()
    } catch (error) {
      return this.reportError(error)
    }
  }

  /**
   * Parse, build the facade and run it.
   *
   * @private
   */
  private async execute(): Promise<number> {
    const parsed: Cli.Arguments = ArgumentParser.parse(this.argv)
    if (parsed.values.help === true) {
      process.stdout.write(USAGE)

      return 0
    }

    const istanbun: Istanbun = Istanbun.create({
      reporters: parsed.values.reporter,
      outputDirectory: parsed.values['output-dir'],
      lcovPath: parsed.values.lcov,
      all: parsed.values.all,
      include: parsed.values.include,
      changedSince: parsed.values['changed-since'],
      open: parsed.values.open,
      watch: parsed.values.watch,
      bunTestArguments: parsed.bunTestArguments,
    })
    const result: IstanbunTypes.Result = await istanbun.run()

    return result.exitCode
  }

  /**
   * Print the error as one line: exit 2 for usage and configuration errors, 1 for anything else.
   *
   * @param {unknown} error The caught error.
   *
   * @private
   */
  private reportError(error: unknown): number {
    if (error instanceof IstanbunError) {
      process.stderr.write(`istanbun: ${error.message}\n`)
      if (error.hint !== undefined) {
        process.stderr.write(`  hint: ${error.hint}\n`)
      }

      return 2
    }

    if (this.isParseError(error) === true) {
      process.stderr.write(`istanbun: ${error.message}\n\n${USAGE}`)

      return 2
    }

    const message: string = error instanceof Error ? error.message : String(error)
    process.stderr.write(`istanbun: ${message}\n`)

    return 1
  }

  /**
   * node:util parseArgs errors carry codes starting with ERR_PARSE_ARGS.
   *
   * @param {unknown} error The caught error.
   *
   * @private
   */
  private isParseError(error: unknown): error is Error & { code: string } {
    if (error instanceof Error === false) {
      return false
    }
    const code: unknown = (error as Error & { code?: unknown }).code

    return typeof code === 'string' && code.startsWith('ERR_PARSE_ARGS')
  }
}
