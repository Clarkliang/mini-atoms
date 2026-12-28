import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

function ImagePreview({ images, start, close }: { images: string[]; start: number; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [index, setIndex] = useState(start)
  const [zoom, setZoom] = useState(false)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  function step(by: number) {
    setZoom(false)
    setIndex((i) => (i + by + images.length) % images.length)
  }
  return (
    <dialog
      ref={dialog}
      className="referencePreview"
      aria-label="参考图预览"
      onCancel={close}
      onKeyDown={(e) => {
        if (images.length > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
          e.preventDefault()
          step(e.key === 'ArrowLeft' ? -1 : 1)
        }
        if (e.key === 'Escape') e.stopPropagation()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="referenceToolbar">
        <span aria-live="polite">参考图 {index + 1} / {images.length}</span>
        {images.length > 1 && (
          <>
            <button type="button" aria-label="上一张" onClick={() => step(-1)}>
              <ChevronLeft size={20} />
            </button>
            <button type="button" aria-label="下一张" onClick={() => step(1)}>
              <ChevronRight size={20} />
            </button>
          </>
        )}
        <button type="button" aria-label="关闭预览" onClick={close}>
          <X size={20} />
        </button>
      </div>
      <div
        className="referenceCanvas"
        onClick={(e) => {
          if (e.target === e.currentTarget) close()
        }}
      >
        <button type="button" aria-label={zoom ? '适应屏幕' : '查看原始尺寸'} onClick={() => setZoom(!zoom)}>
          <img className={zoom ? 'actualSize' : ''} src={images[index]} alt={`参考图 ${index + 1}`} />
        </button>
      </div>
    </dialog>
  )
}

export function ReferenceImages({ images, onRemove }: { images: string[]; onRemove?: (index: number) => void }) {
  const [selected, setSelected] = useState<number | null>(null)
  // 只预览本地压缩数据或由历史记录创建的对象 URL。
  if (!images.length || !images.every((src) => /^(?:blob:|data:image\/(?:webp|jpeg|png);base64,)/.test(src)))
    return null
  return (
    <div className="referenceImages" role="group" aria-label="参考图">
      {images.map((src, i) => (
        <div className="referenceTile" key={i}>
          <button
            type="button"
            className="referenceThumb"
            aria-label={`查看参考图 ${i + 1}`}
            onClick={() => setSelected(i)}
          >
            <img src={src} alt="" loading={onRemove ? 'eager' : 'lazy'} decoding="async" draggable={false} />
          </button>
          {onRemove && (
            <button
              type="button"
              className="referenceRemove"
              aria-label={`移除参考图 ${i + 1}`}
              onClick={() => onRemove(i)}
            >
              <X size={13} strokeWidth={2.5} />
            </button>
          )}
        </div>
      ))}
      {selected !== null && images[selected] && (
        <ImagePreview images={images} start={selected} close={() => setSelected(null)} />
      )}
    </div>
  )
}
