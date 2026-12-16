import ReportOpener from '@/Report/ReportOpener'
import { afterEach, describe, expect, it, mock, spyOn, type Mock } from 'bun:test'

const REAL_PLATFORM: NodeJS.Platform = process.platform

describe('@/Report/ReportOpener', (): void => {
  const opener: ReportOpener = new ReportOpener()

  afterEach((): void => {
    mock.restore()
    Object.defineProperty(process, 'platform', { value: REAL_PLATFORM })
  })

  it.each<[string[], string | undefined]>([
    [['text', 'html'], 'index.html'],
    [['html-spa'], 'index.html'],
    [['lcov', 'text'], 'lcov-report/index.html'],
    [['json', 'text'], undefined],
  ])(
    'should find the html page of the reporters %p',
    (reporters: string[], expected: string | undefined): void => {
      expect(opener.findEntryPoint(reporters)).toBe(expected)
    },
  )

  it.each<[NodeJS.Platform, string[]]>([
    ['darwin', ['open', '/coverage/index.html']],
    ['linux', ['xdg-open', '/coverage/index.html']],
    ['win32', ['cmd', '/c', 'start', '', '/coverage/index.html']],
  ])('should start the opener of %s', (platform: NodeJS.Platform, command: string[]): void => {
    // Arrange
    Object.defineProperty(process, 'platform', { value: platform })
    const spawn: Mock<typeof Bun.spawn> = spyOn(Bun, 'spawn').mockReturnValue({} as Bun.Subprocess)

    // Act
    opener.open('/coverage/index.html')

    // Assert
    expect(spawn.mock.calls[0]?.[0]).toEqual(command)
  })

  it('should warn instead of failing when nothing can open the report', (): void => {
    // Arrange
    spyOn(Bun, 'spawn').mockImplementation((): never => {
      throw new Error('Executable not found in $PATH: "xdg-open"')
    })
    const stderr: Mock<typeof process.stderr.write> = spyOn(
      process.stderr,
      'write',
    ).mockReturnValue(true)

    // Act
    opener.open('/coverage/index.html')

    // Assert
    expect(String(stderr.mock.calls[0]?.[0])).toStartWith(
      'istanbun: could not open /coverage/index.html',
    )
  })
})
