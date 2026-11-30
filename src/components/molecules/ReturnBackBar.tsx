import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { RETURN_PATH_LABELS } from '@/validators/search'
import type { ReturnPath } from '@/validators/search'

export interface ReturnBackBarProps {
  kembali: '' | ReturnPath
}

export function ReturnBackBar({ kembali }: ReturnBackBarProps) {
  if (!kembali) {
    return null
  }

  const label = RETURN_PATH_LABELS[kembali]

  return (
    <div>
      <Link
        to={kembali}
        className="btn btn-ghost btn-sm min-h-9 gap-1.5 px-2 text-base-content/80 hover:text-base-content"
      >
        <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
        <span>Kembali ke {label}</span>
      </Link>
    </div>
  )
}
