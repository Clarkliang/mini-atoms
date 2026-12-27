import assert from 'node:assert/strict'
import test from 'node:test'
import { compareLines } from '../src/lib/line-diff.ts'

function verify(before, after) {
  const rows = compareLines(before, after)
  for (const [name, original] of [
    ['oldNo', before],
    ['newNo', after],
  ]) {
    const lines = rows.filter((row) => row[name] != null)
    assert.ok(lines.every((row, i) => row[name] === i + 1))
    assert.equal(lines.map((row) => row.text).join('\n'), original)
  }
  return rows.map((row) => row.kind)
}

test('版本对比保留原始行号、空白、重复行与行尾', () => {
  assert.deepEqual(verify('a\nb\nc\nb\nd', 'a\nB\nc\nd'), ['same', 'del', 'add', 'same', 'del', 'same'])
  assert.deepEqual(verify('', 'a\n'), ['add', 'add'])
  assert.deepEqual(verify('a', ''), ['del'])
  assert.deepEqual(verify('\n  x\n', '\n  x\n'), ['same', 'same', 'same'])
  assert.deepEqual(compareLines(undefined, 'hello'), [{ text: 'hello', newNo: 1, kind: 'same' }])
})

test('大量短行时仍能完整还原两个版本，保留未变化的首尾', () => {
  const kinds = verify('top\n' + 'a\n'.repeat(19990) + 'end', 'top\n' + 'b\n'.repeat(19990) + 'end')
  assert.equal(kinds.length, 39982)
  assert.equal(kinds[0], 'same')
  assert.equal(kinds.at(-1), 'same')
})
