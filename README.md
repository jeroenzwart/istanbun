<div align="center">
  <img src=".github/logo.svg" width="160" alt="istanbun logo">
  <h1 style="margin: 0; padding: 0">istanbun</h1>
</div>

Istanbul coverage reporters for `bun test`.

`bun test --coverage` can only print a text table or write an lcov file. istanbun runs
`bun test` for you, converts Bun's lcov output into an Istanbul coverage map and renders it
with any [istanbul-reports](https://github.com/istanbuljs/istanbuljs/tree/main/packages/istanbul-reports/lib)
reporter: `html`, `text-summary`, `cobertura`, `clover`, `json`, `teamcity` and more.

istanbun is to Bun what [c8](https://github.com/bcoe/c8) is to Node: it does not instrument
your code. Bun's native coverage feeds the Istanbul reporting stack.

<div align="center">
  <img src=".github/report.png" width="720" alt="Istanbul html coverage report of a bun test run">
</div>

## Features

- Every Istanbul reporter, a `markdown` table for job summaries and pull requests, and
  [your own reporters](#custom-reporters).
- [`--all`](#usage): also count the source files no test loaded.
- [Thresholds](#thresholds) for all files together, with a message that names the metric.
- [`--changed-since`](#usage): the coverage of the lines you changed since a branch.
- [`--lcov`](#usage): merge lcov and Istanbul json files, from CI shards or the packages of a
  monorepo.
- [`--include`](#usage) and [ignore comments](#ignoring-code) to leave code out of the report.
- `--watch` and `--open` for local work.
- [CI recipes](#ci-recipes) for GitLab, GitHub Actions, GitHub code coverage and a badge.
- Configuration in [`bunfig.toml`](#configuration) and a [programmatic API](#programmatic-api).

## Install

```bash
bun add -d @jeroenzwart/istanbun
```

The package installs an `istanbun` command. Without installing, run it with
`bunx @jeroenzwart/istanbun`.

## Usage

```bash
bunx istanbun                                            # bun test --coverage, Istanbul text table
bunx istanbun --reporter html --reporter text-summary
bunx istanbun --reporter cobertura --output-dir reports/coverage
bunx istanbun test/unit --bail                           # non-istanbun arguments go to bun test
bunx istanbun --reporter html -- --bail                  # everything after -- goes to bun test
bunx istanbun --lcov coverage/lcov.info --reporter json  # convert an existing lcov file
bunx istanbun --lcov shard-1.info --lcov shard-2.info    # merge several lcov files into one report
bunx istanbun --lcov coverage/coverage-final.json        # Istanbul json files work too
bunx istanbun --reporter ./reporters/markdown.ts         # a custom reporter module
bunx istanbun --watch --reporter html                    # re-render after every bun test rerun
bunx istanbun --reporter html --open                     # open the html report when it is written
bunx istanbun --all 'src/**/*.ts'                        # also list source files no test loaded
bunx istanbun --include 'src/**/*.ts'                    # leave everything else out of the report
bunx istanbun --changed-since origin/main                # also print the coverage of the changed lines
bunx istanbun --reporter markdown                        # coverage/coverage.md, for a job summary
```

| Flag                             | Default    | Meaning                                                  |
| -------------------------------- | ---------- | -------------------------------------------------------- |
| `--reporter <name>` (repeatable) | `text`     | Reporter name, package name or module path               |
| `--output-dir <path>`            | `coverage` | Directory for file-based reporters                       |
| `--lcov <path>` (repeatable)     | –          | Merge these coverage files instead of running `bun test` |
| `--all <glob>` (repeatable)      | –          | Also report matching source files no test loaded, at 0%  |
| `--include <glob>` (repeatable)  | –          | Limit the report to matching source files                |
| `--changed-since <ref>`          | –          | Also report the coverage of the lines changed since then |
| `--open`                         | off        | Open the html report when it is written                  |
| `--watch`                        | off        | Run `bun test --watch` and regenerate after every rerun  |
| `--help`                         |            | Print usage                                              |
| `--`                             |            | Pass the remaining arguments to `bun test` verbatim      |

Every argument that is not one of the flags above, such as `--isolate`, `--timeout 5000` or
`test/unit`, is passed to `bun test` unchanged and in its original order.

Bun removes a `--` that comes directly after the script name, so `istanbun -- --reporter junit`
reaches istanbun as `istanbun --reporter junit` and istanbun takes `--reporter` itself. To pass
a `bun test` argument that has the same name as an istanbun flag, put an istanbun flag before
the `--` or double the separator:

```bash
bunx istanbun --reporter text -- --reporter junit --reporter-outfile junit.xml
bunx istanbun -- -- --reporter junit --reporter-outfile junit.xml
```

`--coverage-dir` cannot be passed to `bun test` this way: istanbun decides where `lcov.info`
is written. Use `--output-dir` for the report directory, or set `[test].coverageDir` in
`bunfig.toml`.

The exit code is the exit code of `bun test`, so a failing suite still fails your CI. With
`--lcov` the exit code is `0`. In both cases a coverage below a [threshold](#thresholds)
turns an exit code of `0` into `1`. An istanbun flag without its value, an unknown reporter,
`--watch` combined with `--lcov`, a missing `--lcov` file, a `--coverage-dir` argument,
`--open` without an html reporter, a `--changed-since` reference git cannot compare with, a
threshold that is not a percentage or a `bunfig.toml` that cannot produce lcov output exit
with `2` before any test runs. When a
run loads no source file at all, Bun writes no coverage; istanbun then prints a notice,
writes no reports and still returns the exit code of `bun test`.

Reporter names: `clover`, `cobertura`, `html`, `html-spa`, `json`, `json-summary`, `lcov`,
`lcovonly`, `markdown`, `teamcity`, `text`, `text-lcov`, `text-summary`. Any other name is
resolved as a package or a path relative to the working directory, see
[Custom reporters](#custom-reporters).

`markdown` is istanbun's own reporter; the others come from istanbul-reports. It writes a
table with one row per file to `coverage.md` in the output directory. A metric without
anything to cover shows a dash instead of Istanbul's `100%`. With the reporter option
`compare` set to the `coverage-summary.json` of an earlier run, such as the one of your main
branch, the row for all files shows the difference in percentage points: `82.5% (33/40, +1.4)`.
The path is relative to the working directory.
The `json-summary` reporter writes that file. When it is missing, istanbun warns and writes
the table without differences.

`--all` adds the source files that match the glob and that no test loaded. Bun writes no
coverage for those, so without it they do not count at all. Quote the glob, or your shell
expands it. istanbun cannot know which lines of such a file can execute, so it counts every
line that holds code; the numbers for these files are an estimate. Files with only types,
dependencies and the paths in `[test].coveragePathIgnorePatterns` are left out.

`--include` keeps only the source files that match one of the globs, after everything else is
collected. Use it when the coverage holds files you do not own, such as the compiled output
of another workspace package. Bun's `[test].coveragePathIgnorePatterns` does the opposite and
is applied by Bun itself.

`--changed-since` compares your working tree with the point where it left the git reference
and prints the coverage of the lines you added or changed:
`Patch coverage: 84% (42/50 changed lines since origin/main)`. Only lines that hold code
count. The `markdown` reporter shows the same line above its table. Git needs the history
for this, so use `fetch-depth: 0` with `actions/checkout`. Files git does not track yet are
not counted. This needs git 2.30 or newer.

`--open` opens the page of the `html`, `html-spa` or `lcov` reporter with your default
browser, once per run. Where nothing can open it, as in CI, istanbun prints a warning.

A repeated `--lcov` merges the files into one report: hit counts of the same source line are
added up. Use it for sharded CI jobs. The `SF` paths in a file are resolved against the
working directory. In a monorepo, an lcov file inside a package holds paths relative to that
package: a path that exists under the nearest directory with a `package.json` above the lcov
file is resolved there, so `--lcov packages/a/coverage/lcov.info` run from the repository
root finds `packages/a/src`.

A path that ends in `.json` is read as an Istanbul coverage file, the `coverage-final.json`
the `json` reporter writes, and merged with the rest. A json file from another tool counts
statements where lcov counts lines. When such a file and an lcov file cover the same source
file, the total holds both, so pass one of the two per source file.

### Thresholds

```toml
[istanbun.thresholds]
lines = 90
functions = 80
hint = true        # optional: tell when a threshold can be raised
```

A threshold is the minimum percentage for all files together, per metric: `lines`,
`functions`, `statements` or `branches`. It is a percentage such as `90`, not a fraction such
as `0.9`; istanbun stops on a fraction, on a value that is not a number and on a metric it
does not know. When the coverage stays below a threshold, istanbun names the metric on stderr
and the run exits with `1`:

```
istanbun: Coverage for lines (87.5%) does not meet the threshold (90%)
```

Bun reports no branches, so a `branches` threshold always passes, and `statements` equals
`lines`; see [Known limitations](#known-limitations). The thresholds also apply with `--lcov`.

Bun's own `[test].coverageThreshold` works differently: Bun applies it to every file on its
own and does not count the files `--all` adds. With `hint = true` istanbun also tells when
the coverage is a whole percent or more above a threshold, so you can raise it:
`Coverage for lines is 93.2%: the threshold of 90% can be raised to 93%`.

### Ignoring code

istanbun leaves out the code your source files mark with the comments of c8 and Istanbul:

```typescript
// Anywhere in the file: leave the whole file out.
/* istanbul ignore file */

// On its own line: the next line, or the next three lines.
/* c8 ignore next */
/* c8 ignore next 3 */

// After code: this line only.
const fallback = load() /* c8 ignore next */

// Every line up to and including the stop comment.
/* c8 ignore start */
/* c8 ignore stop */
```

The comments work on whole lines, as in c8. The function totals of a file come from Bun and
do not change. `istanbul ignore next` is not supported: it ignores a statement, and Bun's
coverage has lines only. The comments apply to lcov input; an Istanbul json file passed with
`--lcov` is taken as it is.

## CI recipes

### GitLab CI

The `cobertura` reporter gives GitLab the line coverage it shows in merge request diffs, and
the `coverage` pattern reads the percentage from the `text-summary` output:

```yaml
test:
  image: oven/bun:1
  script:
    - bun install --frozen-lockfile
    - bunx istanbun --reporter text-summary --reporter cobertura
  coverage: '/Lines\s*:\s*(\d+\.?\d*)%/'
  artifacts:
    reports:
      coverage_report:
        coverage_format: cobertura
        path: coverage/cobertura-coverage.xml
```

### GitHub Actions

Show the coverage table on the summary page of the run and keep the html report as an
artifact:

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v2
      - run: bun install --frozen-lockfile
      - run: bunx istanbun --reporter markdown --reporter html
      - run: cat coverage/coverage.md >> "$GITHUB_STEP_SUMMARY"
        if: always()
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: coverage
          path: coverage
```

To put the same table in a comment on the pull request, give the job the permission
`pull-requests: write` and add a step. `--edit-last` updates the last comment of the
workflow's account instead of adding a new one on every push, so use it where no other
workflow comments on pull requests:

```yaml
- run: gh pr comment "$NUMBER" --body-file coverage/coverage.md --edit-last --create-if-none
  if: github.event_name == 'pull_request'
  env:
    GH_TOKEN: ${{ github.token }}
    NUMBER: ${{ github.event.pull_request.number }}
```

### GitHub code coverage

GitHub Code Quality shows coverage in pull requests and can block a merge on it. It accepts
Cobertura XML only, which Bun cannot write and istanbun can. The workflow must run on pushes
to the default branch as well, because GitHub compares a pull request with that branch:

```yaml
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      code-quality: write
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v2
      - run: bun install --frozen-lockfile
      - run: bunx istanbun --reporter cobertura
      - uses: actions/upload-code-coverage@v1
        with:
          file: coverage/cobertura-coverage.xml
          language: TypeScript
          label: code-coverage/bun
```

### Coverage badge

The `json-summary` reporter writes `coverage-summary.json`. Publish that file at a public
address, for example with GitHub Pages next to the html report, and let shields.io read the
percentage from it:

```markdown
![coverage](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fexample.github.io%2Fproject%2Fcoverage-summary.json&query=%24.total.lines.pct&suffix=%25&label=coverage)
```

## Configuration

istanbun reads `bunfig.toml` from the working directory. Defaults for the CLI flags live in
an `[istanbun]` table; Bun ignores tables it does not know.

```toml
[test]
coverageReporter = ["text", "lcov"]   # Bun's own setting, see "Known limitations"
coverageDir = "coverage"              # Bun's own setting

[istanbun]
reporters = ["html", "text-summary"]
outputDir = "coverage"
all = ["src/**/*.ts"]                 # same as --all
include = ["src/**/*.ts"]             # same as --include

[istanbun.thresholds]                 # see "Thresholds"
lines = 90

[istanbun.watermarks]                 # below the first number is low, from the second is high
lines = [60, 90]
statements = [60, 90]

[istanbun.reporterOptions.html]
skipFull = true                       # hide files with 100% coverage

[istanbun.reporterOptions.text]
maxCols = 120

[istanbun.reporterOptions.markdown]
compare = "base/coverage-summary.json"   # show the difference with an earlier run
```

Precedence for reporters and the output directory: CLI flag, then `[istanbun]`, then
`[test].coverageDir` (output directory only), then the built-in defaults.

`[istanbun.watermarks]` sets where the html and text reports change colour, per metric:
`statements`, `functions`, `branches` and `lines`. A metric you leave out keeps Istanbul's
`[50, 80]`.

`[istanbun.reporterOptions.<reporter>]` holds the options for one reporter, keyed by the
name used in `reporters`. They are passed to the reporter as they are; see the
[istanbul-reports](https://github.com/istanbuljs/istanbuljs/tree/main/packages/istanbul-reports/lib)
source of each reporter for what it accepts, such as `skipEmpty`, `skipFull`, `maxCols`,
`projectRoot` or `file`. The programmatic `reporterOptions` option replaces the bunfig table
as a whole.

The `lcov` and `lcovonly` reporters write their own `lcov.info` into the output directory.
When that is Bun's `coverageDir`, Istanbul's file replaces the one Bun wrote; the coverage
data is the same, only the formatting differs.

Everything else in `[test]` (`coverageThreshold`, `coveragePathIgnorePatterns`,
`coverageSkipTestFiles`, `coverageIgnoreSourcemaps`, `root`, `preload`) is applied by Bun
itself before istanbun sees the lcov file, so it works without any istanbun configuration.

## Custom reporters

A reporter that is not built in is loaded as a module: an installed package name or a path
relative to the working directory, in JavaScript or TypeScript. The module exports a class
that extends `ReportBase` from `istanbul-lib-report`, as its default export or as
`module.exports`. The constructor receives the options from `[istanbun.reporterOptions]`.

```typescript
import { ReportBase, type Context, type ReportNode } from 'istanbul-lib-report'

export default class LinesReporter extends ReportBase {
  public constructor(private readonly options: { file?: string }) {
    super()
  }

  public onStart(root: ReportNode, context: Context): void {
    const writer = context.writer.writeFile(this.options.file ?? 'lines.txt')
    writer.write(`${root.getCoverageSummary(false).lines.pct}%\n`)
    writer.close()
  }
}
```

```bash
bunx istanbun --reporter ./reporters/LinesReporter.ts
```

A name that cannot be resolved exits with `UNKNOWN_REPORTER`, and a module that does not
export a reporter class with `INVALID_REPORTER`, both before any test runs.

## Known limitations

**No function names or branches.** Bun's lcov contains per-line hit counts and function
totals only. JavaScriptCore reports neither branches nor function names, as Bun's own
cobertura reporter PR puts it ([oven-sh/bun#40218](https://github.com/oven-sh/bun/pull/40218);
see also [oven-sh/bun#7100](https://github.com/oven-sh/bun/issues/7100)). Branches therefore
read `100% (0/0)`. Functions show the totals Bun reports, such as `66.66% (2/3)`, but not
which function is uncovered: istanbun lists them as `(unnamed_0)`, `(unnamed_1)` and so on,
at line `0`, in the reports that name functions (`cobertura`, `lcov`). When several lcov
files are merged, the function total of a file is the highest count of one run, which can be
lower than the real total. istanbun already parses `FN`, `FNDA` and `BRDA` records, so richer
output from a future Bun is picked up automatically.

**bunfig overrides the CLI.** Bun's documentation says command-line flags override
`bunfig.toml`, but for coverage the opposite holds (measured on Bun 1.4.2):
`[test].coverageReporter` and `[test].coverageDir` win over `--coverage-reporter` and
`--coverage-dir`. istanbun detects this. When your bunfig sets `coverageReporter` without
`"lcov"`, istanbun stops with a clear message instead of running tests that cannot produce
an lcov file. When `coverageDir` is set, istanbun reads the lcov file from there.

**`.env` files.** Bun loads `.env`, `.env.development` and `.env.local` when it starts
istanbun, and `bun test` would see those values as real environment variables, which win
over `.env.test`. The CLI removes the keys Bun loaded before it starts `bun test`, so your
tests get the same `.env` files as with a plain `bun test`. Variables from the real
environment (`KEY=value istanbun`) keep their precedence. This works on Linux and macOS;
on other platforms the loaded keys still reach `bun test`. They also do when the check
fails, and istanbun then warns on stderr. The programmatic API passes the host's
`process.env` to `bun test` as it is, including what Bun loaded from `.env` files for the
host. Start the host with `bun --no-env-file` to let `bun test` load its own files.

## Programmatic API

```typescript
import { Istanbun } from '@jeroenzwart/istanbun'

const result = await Istanbun.create({
  reporters: ['html', 'text-summary'],
  outputDirectory: 'coverage',
  bunTestArguments: ['test/unit'],
  onReport: coverageMap => console.log(coverageMap.getCoverageSummary().lines.pct),
}).run()

result.exitCode // exit code of bun test, or 1 when the coverage misses a threshold
result.coverageMap // istanbul-lib-coverage CoverageMap
```

Options: `reporters`, `outputDirectory`, `reporterOptions`, `watermarks`, `all`, `include`,
`thresholds`, `changedSince`, `open`, `bunTestArguments`, `lcovPath` (one path or a list to
merge), `watch`, `workingDirectory` and `onReport`. Unset options fall back to `bunfig.toml`
as described above. In watch mode `run()` resolves when `bun test` exits and `onReport` is called after
every rerun. Configuration errors throw an `IstanbunError` with a `code` such as
`UNKNOWN_REPORTER` or `LCOV_REPORTER_NOT_CONFIGURED` and an optional `hint`.

## Development

See [DEVELOPMENT.md](DEVELOPMENT.md) for setup, scripts, project structure and tests.

## License

MIT
