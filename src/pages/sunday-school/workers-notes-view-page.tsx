import {useConfirm} from '@/components/confirm-dialog'
import {ScaledPage} from '@/components/print/scaled-page'
import {DocumentHeader, SettingsAction} from '@/components/schedule/document-header'
import {PageSpinner} from '@/components/ui/spinner'
import {WorkersNotesPage1} from '@/components/workers-notes/workers-notes-page-1'
import {WorkersNotesPage2} from '@/components/workers-notes/workers-notes-page-2'
import {exportFixedPagePdf} from '@/lib/fixed-page-pdf'
import {schedulesQueries} from '@/lib/queries/schedules'
import {workersNotesQueries} from '@/lib/queries/workers-notes'
import {deleteWorkersNotesEdition, updateWorkersNotesEdition, workersNotesKeys} from '@/lib/workers-notes-api'
import {type WorkersNotesTerm, termRangeLabel, termSlug} from '@/lib/workers-notes-core'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {getRouteApi, useNavigate} from '@tanstack/react-router'
import {Trash2} from 'lucide-react'
import {useRef, useState} from 'react'
import {toast} from 'sonner'

import {RegionOverlay} from './region-overlay'

const routeApi = getRouteApi('/_app/schedules/sunday-school/$id/')

export function WorkersNotesViewPage() {
  const {confirm, dialog: confirmDialog} = useConfirm()
  const {id} = routeApi.useParams()
  const editionId = Number(id)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [exporting, setExporting] = useState(false)
  const page1Ref = useRef<HTMLDivElement>(null)
  const page2Ref = useRef<HTMLDivElement>(null)

  const {data: edition, isLoading} = useQuery({
    ...workersNotesQueries.detail(editionId),
    enabled: Number.isFinite(editionId),
  })
  const {data: settings} = useQuery(schedulesQueries.settings())

  const patch = useMutation({
    mutationFn: (body: {status?: 'draft' | 'final'}) => updateWorkersNotesEdition(editionId, body),
    onSuccess: () => queryClient.invalidateQueries({queryKey: workersNotesKeys.all}),
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed to update'),
  })

  const remove = useMutation({
    mutationFn: () => deleteWorkersNotesEdition(editionId),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: workersNotesKeys.all})
      navigate({to: '/schedules/sunday-school'})
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed to delete'),
  })

  if (isLoading || !edition || !settings) return <PageSpinner />

  const term = edition.term as WorkersNotesTerm
  const editMode = edition.status === 'draft'
  const label = termRangeLabel(edition.year, term)
  const go = (sub: 'theme' | 'blocks' | 'months' | 'lessons') =>
    navigate({to: `/schedules/sunday-school/$id/${sub}`, params: {id: String(editionId)}})

  return (
    <div className="space-y-4 p-4 md:p-6">
      {confirmDialog}
      <DocumentHeader
        onBack={() => navigate({to: '/schedules/sunday-school'})}
        title={label}
        status={edition.status}
        onFinalize={() => patch.mutate({status: 'final'})}
        onReopen={() => patch.mutate({status: 'draft'})}
        statusPending={patch.isPending}
        exporting={exporting}
        downloads={[
          {
            label: 'PDF',
            onSelect: async () => {
              if (!page1Ref.current || !page2Ref.current) return
              setExporting(true)
              try {
                await exportFixedPagePdf(
                  [page1Ref.current, page2Ref.current],
                  `workers-notes-${termSlug(edition.year, term)}`,
                )
              } catch (e) {
                toast.error(e instanceof Error ? e.message : 'Export failed')
              } finally {
                setExporting(false)
              }
            },
          },
        ]}
        settings={(close) => (
          <SettingsAction
            icon={<Trash2 />}
            destructive
            onClick={() => {
              close()
              confirm({
                title: `Delete the ${label} edition?`,
                description: 'This cannot be undone.',
                confirmLabel: 'Delete',
                onConfirm: () => remove.mutate(),
              })
            }}
          >
            Delete this edition
          </SettingsAction>
        )}
      />

      <p className="text-muted-foreground text-sm">
        {editMode
          ? 'Click any part of the page to edit it. Finalize locks editing; PDF export works either way.'
          : 'Final — editing is locked. Reopen to make changes.'}
      </p>

      <div className="grid gap-6 2xl:grid-cols-2">
        <div className="rounded border bg-white shadow-sm">
          <ScaledPage zoom="fit">
            <div style={{position: 'relative'}}>
              <WorkersNotesPage1
                ref={page1Ref}
                churchName={settings.workersNotes.churchName}
                logoPath={settings.workersNotes.useLogoHeader ? settings.logoPath : null}
                year={edition.year}
                term={term}
                theme={edition.theme}
                blocks={edition.blocks}
                months={edition.months}
              />
              {/* Hit zones are measured from the page's own DOM, so they track
                  content instead of drifting (ADR 0005 keeps them in a wrapper). */}
              {editMode ? <RegionOverlay pageRef={page1Ref} onOpen={go} deps={edition} /> : null}
            </div>
          </ScaledPage>
        </div>

        <div className="rounded border bg-white shadow-sm">
          <ScaledPage zoom="fit">
            <div style={{position: 'relative'}}>
              <WorkersNotesPage2
                ref={page2Ref}
                year={edition.year}
                term={term}
                months={edition.months}
                lessonRows={edition.lessonRows}
              />
              {editMode ? <RegionOverlay pageRef={page2Ref} onOpen={go} deps={edition} /> : null}
            </div>
          </ScaledPage>
        </div>
      </div>
    </div>
  )
}
