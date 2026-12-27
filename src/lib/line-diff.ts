export type CodeLine = {
  text: string
  kind: 'same' | 'add' | 'del'
  oldNo?: number
  newNo?: number
}

const lines = (text: string) => (text ? text.split('\n') : [])

/** 仅比较源码文本。先跳过相同的头尾，再对中间部分求最长公共子序列。 */
export function compareLines(before: string | undefined, after: string): CodeLine[] {
  const now = lines(after)
  if (before === undefined) return now.map((text, n) => ({ kind: 'same', text, newNo: n + 1 }))
  const old = lines(before)
  const rows: CodeLine[] = []
  let i = 0,
    j = 0
  const keep = () => rows.push({ kind: 'same', text: now[j], oldNo: ++i, newNo: ++j })
  const remove = () => rows.push({ kind: 'del', text: old[i], oldNo: ++i })
  const insert = () => rows.push({ kind: 'add', text: now[j], newNo: ++j })
  while (i < old.length && old[i] === now[j]) keep()
  let endOld = old.length,
    endNew = now.length
  while (endOld > i && endNew > j && old[endOld - 1] === now[endNew - 1]) {
    endOld--
    endNew--
  }

  const width = endNew - j + 1
  const size = (endOld - i + 1) * width
  // 评分表最多约 1 MiB。超出时将中间整段显示为替换，避免在大量短行上分配巨型矩阵。
  if (size <= 512 * 1024 && i < endOld && j < endNew) {
    const scores = new Uint16Array(size)
    const offset = i * width + j
    for (let m = endOld - 1; m >= i; m--) {
      for (let n = endNew - 1; n >= j; n--) {
        const k = m * width + n - offset
        scores[k] = old[m] === now[n] ? scores[k + width + 1] + 1 : Math.max(scores[k + width], scores[k + 1])
      }
    }
    while (i < endOld && j < endNew) {
      const k = i * width + j - offset
      if (old[i] === now[j]) keep()
      else if (scores[k + width] >= scores[k + 1]) remove()
      else insert()
    }
  }
  while (i < endOld) remove()
  while (j < endNew) insert()
  while (j < now.length) keep()
  return rows
}
