'use client'

import { useEffect } from 'react'
import { reportError } from '@/lib/telemetry'

export default function StudioError({ error }: { error: unknown }) {
  useEffect(() => reportError('react', error), [error])
  return (
    <main role="alert">
      <p>工作台运行出错，请刷新后重试。</p>
      <button className="btn black" onClick={() => location.reload()}>刷新工作台</button>
    </main>
  )
}
