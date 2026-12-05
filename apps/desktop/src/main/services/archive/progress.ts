/** 7-Zip 控制台百分比解析与任务进度映射。 */
/** 从 7z 的一段输出中取最后一个百分比；没有则返回 null。 */
export function parsePercent(text: string): number | null {
  const matches = text.matchAll(/(\d{1,3})\s*%/g)
  let last: number | null = null
  for (const match of matches) {
    const value = Number.parseInt(match[1], 10)
    if (Number.isFinite(value)) last = value
  }
  return last
}

/** 把单步 0..100 映射到整个任务的区间（例如 tar.gz 的两段式）。 */
export function mapPercent(percent: number, range: [number, number]): number {
  const clamped = Math.max(0, Math.min(100, percent))
  return range[0] + ((range[1] - range[0]) * clamped) / 100
}
