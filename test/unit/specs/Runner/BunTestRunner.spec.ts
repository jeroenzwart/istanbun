import CoveragePlan from '@/Config/CoveragePlan'
import BunTestRunner from '@/Runner/BunTestRunner'
import { FIXTURE_PROJECT_DIRECTORY } from '#test/helpers/Fixtures'
import TemporaryDirectory from '#test/helpers/TemporaryDirectory'
import { waitUntil } from '#test/helpers/Waiting'
import { afterEach, beforeEach, describe, expect, it, spyOn, type Mock } from 'bun:test'
import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const FAILING_TEST: string = [
  "import { sign } from './src/calculator'",
  "import { expect, it } from 'bun:test'",
  "it('fails', () => { expect(sign(-1)).toBe('positive') })",
].join('\n')

const PASSING_TEST_WITHOUT_SOURCES: string =
  "import { it } from 'bun:test'\nit('passes', () => {})\n"

const GITHUB_ACTIONS: string | undefined = process.env.GITHUB_ACTIONS

const BIN_PATH: string = join(import.meta.dir, '..', '..', '..', '..', 'bin', 'istanbun.ts')

// A watch run starts two Bun processes and waits for reruns, which takes longer than the default.
const WATCH_TIMEOUT_MILLISECONDS: number = 30000

type WatchRun = {
  subprocess: Bun.Subprocess<'ignore', 'pipe', 'ignore'>
  countTables: () => number
  /** Resolves when istanbun and the bun test it started have both closed stdout. */
  outputClosed: Promise<void>
}

// These specs spawn a real `bun test` in a copy of the fixture project. Watch mode only ends on
// a signal, so those specs run the real bin as a separate process and signal that.
describe('@/Runner/BunTestRunner', (): void => {
  let project: TemporaryDirectory
  let reported: { path: string; content: string }[]

  /**
   * Record the lcov path and content; the content must be read before the runner cleans up.
   *
   * @param {string} lcovPath The reported lcov path.
   */
  async function recordLcov(lcovPath: string): Promise<void> {
    reported.push({ path: lcovPath, content: readFileSync(lcovPath, 'utf8') })
  }

  beforeEach((): void => {
    project = TemporaryDirectory.create().copyFrom(FIXTURE_PROJECT_DIRECTORY)
    reported = []
    // The spawned `bun test` would turn its intended failures into error annotations on the CI run.
    delete process.env.GITHUB_ACTIONS
  })

  afterEach((): void => {
    if (GITHUB_ACTIONS !== undefined) {
      process.env.GITHUB_ACTIONS = GITHUB_ACTIONS
    }
    project.remove()
  })

  it('should report the lcov from a temporary directory and remove it afterwards', async (): Promise<void> => {
    // Arrange
    const plan: CoveragePlan = CoveragePlan.create({ test: {}, istanbun: {} }, {})
    const runner: BunTestRunner = BunTestRunner.create(project.path, plan, false)

    // Act
    const exitCode: number = await runner.run([], recordLcov)

    // Assert
    expect(exitCode).toBe(0)
    expect(reported).toHaveLength(1)
    expect(reported[0]?.content).toContain('SF:src/calculator.ts')
    expect(existsSync(dirname(reported[0]?.path ?? ''))).toBe(false)
  })

  it('should read the lcov from the coverageDir that bunfig pins', async (): Promise<void> => {
    // Arrange
    project.write('bunfig.toml', '[test]\ncoverageDir = "bun-coverage"\n')
    const plan: CoveragePlan = CoveragePlan.create(
      { test: { coverageDir: 'bun-coverage' }, istanbun: {} },
      {},
    )
    const runner: BunTestRunner = BunTestRunner.create(project.path, plan, false)

    // Act
    await runner.run([], recordLcov)

    // Assert
    expect(reported[0]?.path).toBe(join(project.path, 'bun-coverage', 'lcov.info'))
    expect(existsSync(join(project.path, 'bun-coverage', 'lcov.info'))).toBe(true)
  })

  it('should return the exit code of a failing bun test', async (): Promise<void> => {
    // Arrange
    project.write('failing.test.ts', FAILING_TEST)
    const plan: CoveragePlan = CoveragePlan.create({ test: {}, istanbun: {} }, {})
    const runner: BunTestRunner = BunTestRunner.create(project.path, plan, false)

    // Act
    const exitCode: number = await runner.run([], recordLcov)

    // Assert
    expect(exitCode).toBe(1)
    expect(reported).toHaveLength(1)
  })

  it('should pass the arguments to bun test', async (): Promise<void> => {
    // Arrange
    project.write('failing.test.ts', FAILING_TEST)
    const plan: CoveragePlan = CoveragePlan.create({ test: {}, istanbun: {} }, {})
    const runner: BunTestRunner = BunTestRunner.create(project.path, plan, false)

    // Act
    const exitCode: number = await runner.run(['calculator'], recordLcov)

    // Assert
    expect(exitCode).toBe(0)
  })

  it.each([
    ['a passing test that loads no source file', 'passing', PASSING_TEST_WITHOUT_SOURCES, 0],
    ['a test file with a syntax error', 'broken', 'export const = ;\n', 1],
  ])(
    'should return the exit code without reporting for %s',
    async (
      _case: string,
      name: string,
      content: string,
      expectedExitCode: number,
    ): Promise<void> => {
      // Arrange
      project.write(`${name}.test.ts`, content)
      const plan: CoveragePlan = CoveragePlan.create({ test: {}, istanbun: {} }, {})
      const runner: BunTestRunner = BunTestRunner.create(project.path, plan, false)
      const stderr: Mock<typeof process.stderr.write> = spyOn(process.stderr, 'write')

      // Act
      const exitCode: number = await runner.run([name], recordLcov)
      const messages: unknown[] = stderr.mock.calls.map((call: unknown[]): unknown => call[0])
      stderr.mockRestore()

      // Assert
      expect(exitCode).toBe(expectedExitCode)
      expect(reported).toEqual([])
      expect(messages).toEqual([
        'istanbun: bun test loaded no source files, so no reports were written\n',
      ])
    },
  )

  it('should find bun when it is not on the PATH', (): void => {
    // Act
    const result: Bun.SyncSubprocess = Bun.spawnSync([process.execPath, BIN_PATH], {
      cwd: project.path,
      env: { ...process.env, PATH: '/usr/bin:/bin' },
    })

    // Assert
    expect(result.exitCode).toBe(0)
  })

  describe('in watch mode', (): void => {
    let temporary: TemporaryDirectory
    let run: WatchRun

    /**
     * Start `istanbun --watch` in the project, with its own temp directory so leftovers show.
     *
     * @param {string[]} watchArguments Extra command-line arguments.
     */
    function startWatching(watchArguments: string[] = []): WatchRun {
      const subprocess: Bun.Subprocess<'ignore', 'pipe', 'ignore'> = Bun.spawn(
        [process.execPath, BIN_PATH, '--watch', ...watchArguments],
        {
          cwd: project.path,
          env: { ...process.env, TMPDIR: temporary.path },
          stdin: 'ignore',
          stdout: 'pipe',
          stderr: 'ignore',
        },
      )
      let output: string = ''
      const outputClosed: Promise<void> = (async (): Promise<void> => {
        const decoder: TextDecoder = new TextDecoder()
        for await (const chunk of subprocess.stdout) {
          output += decoder.decode(chunk, { stream: true })
        }
      })()

      return {
        subprocess,
        countTables: (): number => output.split('All files').length - 1,
        outputClosed,
      }
    }

    /**
     * The temporary lcov directories istanbun left behind.
     */
    function leftoverDirectories(): string[] {
      return readdirSync(temporary.path).filter((name: string): boolean =>
        name.startsWith('istanbun-'),
      )
    }

    beforeEach((): void => {
      temporary = TemporaryDirectory.create()
    })

    afterEach((): void => {
      run.subprocess.kill('SIGKILL')
      temporary.remove()
    })

    it(
      'should report again after a rerun that leaves the coverage unchanged',
      async (): Promise<void> => {
        // Act
        run = startWatching()
        await waitUntil((): boolean => run.countTables() === 1)
        appendFileSync(join(project.path, 'calculator.test.ts'), '// rerun\n')
        await waitUntil((): boolean => run.countTables() === 2)
        run.subprocess.kill('SIGINT')
        await run.subprocess.exited
        await run.outputClosed

        // Assert
        expect(leftoverDirectories()).toEqual([])
      },
      WATCH_TIMEOUT_MILLISECONDS,
    )

    it(
      'should report once per run when a reporter writes lcov.info into the watched directory',
      async (): Promise<void> => {
        // Arrange
        project.write('bunfig.toml', '[test]\ncoverageDir = "coverage"\n')

        // Act
        run = startWatching(['--reporter', 'text', '--reporter', 'lcovonly'])
        await waitUntil((): boolean => run.countTables() >= 1)
        await Bun.sleep(1000)
        const tables: number = run.countTables()
        run.subprocess.kill('SIGINT')
        await run.subprocess.exited

        // Assert
        expect(tables).toBe(1)
      },
      WATCH_TIMEOUT_MILLISECONDS,
    )

    it(
      'should stop bun test and clean up on SIGTERM',
      async (): Promise<void> => {
        // Act
        run = startWatching()
        await waitUntil((): boolean => run.countTables() === 1)
        run.subprocess.kill('SIGTERM')
        await run.subprocess.exited
        await run.outputClosed

        // Assert
        expect(leftoverDirectories()).toEqual([])
      },
      WATCH_TIMEOUT_MILLISECONDS,
    )
  })
})
