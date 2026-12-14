import {useAppForm} from '@/components/form/app-form'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Input} from '@/components/ui/input'
import {PageSpinner} from '@/components/ui/spinner'
import {workersNotesQueries} from '@/lib/queries/workers-notes'
import {type BettyLukensStory, saveBettyLukensStory, workersNotesKeys} from '@/lib/workers-notes-api'
import {MAX_LESSON_NUMBER} from '@/lib/workers-notes-core'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useMemo, useState} from 'react'
import {toast} from 'sonner'
import {z} from 'zod'

// The Betty Lukens catalogue. The number is what a Lesson Row prints; the title
// only labels the picker and seeds Points to Emphasize, so a title typo is
// cosmetic while a number mismatch is not.
export function SundaySchoolLessonsPane() {
  const queryClient = useQueryClient()
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<BettyLukensStory | null>(null)

  const {data: stories, isLoading} = useQuery(workersNotesQueries.stories())

  const save = useMutation({
    mutationFn: ({number, ...body}: {number: number; title: string; page: number | null; lastPoints: string | null}) =>
      saveBettyLukensStory(number, body),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: workersNotesKeys.stories})
      setEditing(null)
      toast.success('Story updated')
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed to save'),
  })

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return stories ?? []
    return (stories ?? []).filter(
      (s) =>
        s.title.toLowerCase().includes(q) || String(s.number) === q || (s.lastPoints ?? '').toLowerCase().includes(q),
    )
  }, [stories, query])

  if (isLoading) return <PageSpinner />

  function openEditor(s: BettyLukensStory) {
    setEditing(s)
  }

  const column = dataTableColumns<(typeof filtered)[number]>()
  const columns = column.columns([
    column.display({
      id: 'col0',
      header: '#',
      meta: {headerClassName: 'w-16', cellClassName: 'font-mono'},
      cell: ({row}) => {
        const s = row.original
        return s.number
      },
    }),
    column.display({
      id: 'title',
      header: 'Title',

      cell: ({row}) => {
        const s = row.original
        return s.title
      },
    }),
    column.display({
      id: 'page',
      header: 'Page',
      meta: {headerClassName: 'w-20', cellClassName: 'text-muted-foreground'},
      cell: ({row}) => {
        const s = row.original
        return s.page ?? '—'
      },
    }),
    column.display({
      id: 'lastPointsWritten',
      header: 'Last points written',
      meta: {cellClassName: 'text-muted-foreground text-xs'},
      cell: ({row}) => {
        const s = row.original
        return s.lastPoints ?? '—'
      },
    }),
  ])

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Betty Lukens Lessons</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-muted-foreground text-sm">
            {stories?.length ?? 0} of {MAX_LESSON_NUMBER} stories from the book&apos;s table of contents. The number is
            what prints on page 2; the title only labels the lesson picker. Page numbers are the least certain field —
            they never print, so correct them only if you care.
          </p>

          <Input
            placeholder="Search by title, number, or points…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="max-w-sm"
          />

          <div className="rounded-md border">
            <DataTable
              data={filtered}
              columns={columns}
              getRowId={(s) => String(s.number)}
              onRowClick={(s) => openEditor(s)}
            />
          </div>
        </CardContent>
      </Card>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Lesson {editing?.number}</DialogTitle>
            <DialogDescription>
              The number is what prints on page 2. The title labels the lesson picker and never prints.
            </DialogDescription>
          </DialogHeader>
          {editing ? (
            <StoryForm
              story={editing}
              onCancel={() => setEditing(null)}
              onSave={(body) => save.mutateAsync({number: editing.number, ...body}).catch(() => {})}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}

const storySchema = z.object({
  title: z.string().trim().min(1, 'Give the story a title'),
  page: z.string().trim().regex(/^\d*$/, 'Enter a page number, or leave it blank'),
  lastPoints: z.string(),
})

function StoryForm({
  story,
  onCancel,
  onSave,
}: {
  story: BettyLukensStory
  onCancel: () => void
  onSave: (body: {title: string; page: number | null; lastPoints: string | null}) => Promise<unknown>
}) {
  const form = useAppForm({
    defaultValues: {
      title: story.title,
      page: story.page == null ? '' : String(story.page),
      lastPoints: story.lastPoints ?? '',
    },
    validators: {onChange: storySchema},
    onSubmit: ({value}) =>
      onSave({
        title: value.title.trim(),
        page: value.page.trim() === '' ? null : Number(value.page),
        lastPoints: value.lastPoints.trim() === '' ? null : value.lastPoints,
      }),
  })
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <div className="space-y-4">
        <form.AppField name="title">{(f) => <f.TextField label="Title" />}</form.AppField>
        <form.AppField name="page">
          {(f) => <f.TextField label="Page in book" inputMode="numeric" className="w-24" placeholder="—" />}
        </form.AppField>
        <form.AppField name="lastPoints">
          {(f) => (
            <f.TextareaField
              label="Last points written"
              description="What a new lesson row prefills with when it lands on this story. Saving an edition's lesson table overwrites this with whatever you wrote there."
              rows={3}
              placeholder="God speaks to us in the Bible. (Psalm 119:24)"
            />
          )}
        </form.AppField>
      </div>
      <DialogFooter className="mt-4">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton>Save</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
