const TIMEOUT_MILLISECONDS: number = 10000
const POLL_MILLISECONDS: number = 5

/**
 * Wait until the condition holds. File-system events and spawned processes have no bounded
 * latency, so sleeping a fixed time is not enough.
 *
 * @param {() => boolean} condition Checked every few milliseconds.
 *
 * @throws {Error} Will throw when the condition does not hold in time.
 */
export async function waitUntil(condition: () => boolean): Promise<void> {
  const deadline: number = performance.now() + TIMEOUT_MILLISECONDS

  while (condition() === false) {
    if (performance.now() > deadline) {
      throw new Error('CONDITION_NOT_MET_IN_TIME')
    }
    await Bun.sleep(POLL_MILLISECONDS)
  }
}
