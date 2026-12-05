import { describe, expect, it } from 'vitest'
import { parseArchiveList } from './list'

const SAMPLE = `Path = sub
Size = 0
Packed Size = 0
Modified = 2026-12-05 16:30:27.6098018
Attributes = D
CRC = 
Encrypted = -
Method = 

Path = hello.txt
Size = 13
Packed Size = 23
Modified = 2026-12-05 16:30:27.6088011
Attributes = A
CRC = 38E6C41A
Encrypted = -

Path = sub\\note.txt
Size = 6
Packed Size = 
Attributes = A
Encrypted = +
`

describe('parseArchiveList', () => {
  it('parses directories and files', () => {
    const entries = parseArchiveList(SAMPLE)
    expect(entries).toHaveLength(3)
    expect(entries[0]).toMatchObject({
      path: 'sub',
      size: 0,
      isDirectory: true,
      encrypted: false
    })
    expect(entries[1]).toMatchObject({
      path: 'hello.txt',
      size: 13,
      packedSize: 23,
      isDirectory: false,
      encrypted: false
    })
    expect(entries[2]).toMatchObject({
      path: 'sub\\note.txt',
      size: 6,
      isDirectory: false,
      encrypted: true
    })
  })

  it('handles empty output', () => {
    expect(parseArchiveList('')).toEqual([])
    expect(parseArchiveList('\r\n\r\n')).toEqual([])
  })
})
