/**
 * 解析 `7z l -slt -ba` 的机器可读输出。
 *
 * 输出是空行分隔的字段块，例如：
 *   Path = sub
 *   Size = 0
 *   Attributes = D
 *   Encrypted = -
 *
 * 这里只做纯文本解析，方便单测；不依赖 7z 进程。
 */
import type { ArchiveEntry } from '@assemble-tools/contracts'

export function parseArchiveList(output: string): ArchiveEntry[] {
  const normalized = output.replace(/\r/g, '').trim()
  if (!normalized) return []

  const blocks = normalized.split(/\n\s*\n/)
  const entries: ArchiveEntry[] = []

  for (const block of blocks) {
    const fields = new Map<string, string>()
    for (const line of block.split('\n')) {
      const separator = line.indexOf(' = ')
      if (separator <= 0) continue
      fields.set(line.slice(0, separator), line.slice(separator + 3))
    }

    const entryPath = fields.get('Path')
    if (!entryPath) continue

    const attributes = fields.get('Attributes') ?? ''
    const size = Number.parseInt(fields.get('Size') ?? '', 10)
    const packedSize = Number.parseInt(fields.get('Packed Size') ?? '', 10)

    entries.push({
      path: entryPath,
      size: Number.isFinite(size) ? size : 0,
      packedSize: Number.isFinite(packedSize) ? packedSize : undefined,
      isDirectory: attributes.startsWith('D'),
      encrypted: (fields.get('Encrypted') ?? '').trim() === '+',
      modifiedAt: fields.get('Modified')
    })
  }

  return entries
}
