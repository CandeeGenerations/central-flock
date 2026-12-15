import {PageHeader} from '@/components/page-header'
import {useNavigate} from '@tanstack/react-router'
import type {ReactNode} from 'react'

/** Common chrome for the four edit sub-pages: back arrow, title, optional aside. */
export function EditShell({
  editionId,
  title,
  subtitle,
  actions,
  children,
}: {
  editionId: number
  title: string
  subtitle?: ReactNode
  actions?: ReactNode
  children: ReactNode
}) {
  const navigate = useNavigate()
  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader
        title={title}
        subtitle={subtitle}
        onBack={() => navigate({to: '/schedules/sunday-school/$id', params: {id: String(editionId)}})}
        actions={actions}
      />
      {children}
    </div>
  )
}
