import LcovWatcher from '@/Runner/LcovWatcher'
import TemporaryDirectory from '#test/helpers/TemporaryDirectory'
import { afterEach, beforeEach, describe, expect, it, mock, spyOn, type Mock } from 'bun:test'
import { join } from 'node:path'

// fs.watch misses writes made within ~10 ms of watch() returning (measured on macOS).
const ARM_MILLISECONDS: number = 50
// Longer than the watcher's 100 ms debounce, to prove no further report follows.
const SETTLE_MILLISECONDS: number = 300
const TIMEOUT_MILLISECONDS: number = 5000
const POLL_MILLISECONDS: number = 5

/**
 * Wait until the condition holds; file-system events have no bounded latency, so sleeping a
 * fixed time is not enough.
 *
 * @param {() => boolean} condition Checked every few milliseconds.
 *
 * @throws {Error} Will throw when the condition does not hold in time.
 */
async function waitUntil(condition: () => boolean): Promise<void> {
  const deadline: number = performance.now() + TIMEOUT_MILLISECONDS

  while (condition() === false) {
    if (performance.now() > deadline) {
      throw new Error('CONDITION_NOT_MET_IN_TIME')
    }
    await Bun.sleep(POLL_MILLISECONDS)
  }
}

describe('@/Runner/LcovWatcher', (): void => {
  let directory: TemporaryDirectory
  let watcher: LcovWatcher
  let reportedPaths: string[]

  beforeEach(async (): Promise<void> => {
    directory = TemporaryDirectory.create()
    reportedPaths = []
    watcher = LcovWatcher.create(directory.path, async (lcovPath: string): Promise<void> => {
      reportedPaths.push(lcovPath)
    })
    watcher.start()
    await Bun.sleep(ARM_MILLISECONDS)
  })

  afterEach((): void => {
    mock.restore()
    watcher.stop()
    directory.remove()
  })

  it('should report once for a burst of lcov.info writes', async (): Promise<void> => {
    // Act
    directory.write('lcov.info', 'first')
    directory.write('lcov.info', 'second')
    await waitUntil((): boolean => reportedPaths.length > 0)
    await Bun.sleep(SETTLE_MILLISECONDS)

    // Assert
    expect(reportedPaths).toEqual([join(directory.path, 'lcov.info')])
  })

  it('should ignore other files in the directory', async (): Promise<void> => {
    // Act
    directory.write('coverage-final.json', '{}')
    await Bun.sleep(SETTLE_MILLISECONDS)

    // Assert
    expect(reportedPaths).toEqual([])
  })

  it('should tell whether a report was still pending when stopped', async (): Promise<void> => {
    // Arrange: the debounce timer is the only observable sign that the event has arrived.
    const setTimeoutSpy: Mock<typeof setTimeout> = spyOn(globalThis, 'setTimeout')

    // Act
    directory.write('lcov.info', 'content')
    await waitUntil((): boolean => setTimeoutSpy.mock.calls.length > 0)
    const wasPending: boolean = watcher.stop()
    await Bun.sleep(SETTLE_MILLISECONDS)

    // Assert
    expect(wasPending).toBe(true)
    expect(reportedPaths).toEqual([])
    expect(watcher.stop()).toBe(false)
  })
})
