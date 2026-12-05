import { describe, expect, it } from 'vitest'
import { mapPercent, parsePercent } from './progress'

describe('7z progress parsing', () => {
  it('parses normal and backspace progress output', () => {
    expect(parsePercent('  0%')).toBe(0)
    expect(parsePercent('\b\b\b 42% 12 - file.txt')).toBe(42)
    expect(parsePercent('100%')).toBe(100)
  })

  it('takes the last percentage in a chunk', () => {
    expect(parsePercent(' 10%\b\b\b 25%\b\b\b 80%')).toBe(80)
  })

  it('returns null when there is no percentage', () => {
    expect(parsePercent('Scanning the drive...')).toBeNull()
    expect(parsePercent('1234 bytes')).toBeNull()
  })

  it('maps a local percentage into a global task range', () => {
    expect(mapPercent(0, [0, 100])).toBe(0)
    expect(mapPercent(50, [0, 65])).toBe(32.5)
    expect(mapPercent(100, [65, 100])).toBe(100)
    expect(mapPercent(120, [50, 60])).toBe(60)
    expect(mapPercent(-5, [50, 60])).toBe(50)
  })
})
