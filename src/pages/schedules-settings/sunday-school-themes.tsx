import {useConfirm} from '@/components/confirm-dialog'
import {useAppForm} from '@/components/form/app-form'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {PageSpinner} from '@/components/ui/spinner'
import {workersNotesQueries} from '@/lib/queries/workers-notes'
import {type YearlyTheme, deleteYearlyTheme, saveYearlyTheme, workersNotesKeys} from '@/lib/workers-notes-api'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {ArrowLeft, Plus, Trash2} from 'lucide-react'
import {useState} from 'react'
import {toast} from 'sonner'

export type ThemeFields = Omit<YearlyTheme, 'id' | 'year'>

const EMPTY: ThemeFields = {
  songTitle: '',
  songCredit: '',
  chorusLyrics: '',
  tagLyrics: '',
  verseText: '',
  verseRef: '',
  growthPlan: '',
}

// One row per calendar year, shared by all three editions of that year — so the
// chorus is typed once and an old edition re-exports with the theme it was
// printed with rather than the current one.
export function SundaySchoolThemesPane() {
  const {confirm, dialog: confirmDialog} = useConfirm()
  const queryClient = useQueryClient()
  const {data: themes, isLoading} = useQuery(workersNotesQueries.themes())
  // Selection is derived rather than stored, so it can't go stale when the
  // list refetches after a save.
  // null = list view. A year number opens that year's form; -1 returns to the
  // list without clearing which year was last opened.
  const [pickedYear, setPickedYear] = useState<number | null>(null)
  const selected = pickedYear == null || pickedYear < 0 ? null : (themes?.find((t) => t.year === pickedYear) ?? null)

  const save = useMutation({
    mutationFn: ({year, body}: {year: number; body: ThemeFields}) => saveYearlyTheme(year, body),
    onSuccess: (row) => {
      queryClient.invalidateQueries({queryKey: workersNotesKeys.themes})
      queryClient.invalidateQueries({queryKey: workersNotesKeys.all})
      setPickedYear(row.year)
      toast.success(`${row.year} theme saved`)
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed to save'),
  })

  const remove = useMutation({
    mutationFn: (year: number) => deleteYearlyTheme(year),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: workersNotesKeys.themes})
      queryClient.invalidateQueries({queryKey: workersNotesKeys.all})
      setPickedYear(-1)
      toast.success('Theme deleted')
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed to delete'),
  })

  if (isLoading) return <PageSpinner />

  // A new year starts from the most recent one — the shape (chorus, tag, verse)
  // is stable even though every word changes.
  function addNextYear() {
    const latest = themes?.[themes.length - 1]
    const year = latest ? latest.year + 1 : new Date().getFullYear()
    if (themes?.some((t) => t.year === year)) return
    // The shape carries over, the words don't — a new year needs its own song,
    // chorus, tag, and verse. Only the growth plan tends to survive intact.
    const seed: ThemeFields = latest
      ? {...latest, songTitle: '', songCredit: '', chorusLyrics: '', tagLyrics: '', verseText: '', verseRef: ''}
      : EMPTY
    save.mutate({year, body: seed})
  }

  // One row per year, so a couple of decades of themes stay scannable. Picking
  // a year swaps the list for that year's form.
  if (selected) {
    return (
      <div className="space-y-4">
        {confirmDialog}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => setPickedYear(-1)}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <span className="text-2xl font-bold">{selected.year} Theme</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            disabled={remove.isPending}
            onClick={() => {
              confirm({
                title: `Delete the ${selected.year} theme?`,
                description: `Any ${selected.year} edition will print without a theme until you add one back.`,
                confirmLabel: 'Delete',
                onConfirm: () => remove.mutate(selected.year),
              })
            }}
          >
            <Trash2 className="mr-1 h-4 w-4" />
            Delete
          </Button>
        </div>
        <ThemeForm
          key={selected.year}
          theme={selected}
          saving={save.isPending}
          onSave={(body) => save.mutate({year: selected.year, body})}
        />
      </div>
    )
  }

  const sortedThemes = [...(themes ?? [])].sort((a, b) => b.year - a.year)

  const column = dataTableColumns<(typeof sortedThemes)[number]>()
  const columns = column.columns([
    column.display({
      id: 'year',
      header: 'Year',
      meta: {headerClassName: 'w-20', cellClassName: 'font-medium'},
      cell: ({row}) => {
        const t = row.original
        return t.year
      },
    }),
    column.display({
      id: 'themeSong',
      header: 'Theme song',

      cell: ({row}) => {
        const t = row.original
        return t.songTitle || <span className="text-muted-foreground">—</span>
      },
    }),
    column.display({
      id: 'verse',
      header: 'Verse',
      meta: {headerClassName: 'hidden sm:table-cell', cellClassName: 'text-muted-foreground hidden sm:table-cell'},
      cell: ({row}) => {
        const t = row.original
        return t.verseRef || '—'
      },
    }),
  ])

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
          <CardTitle>Yearly Themes</CardTitle>
          <Button size="sm" variant="outline" onClick={addNextYear} disabled={save.isPending}>
            <Plus className="mr-1 h-4 w-4" />
            Add year
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-muted-foreground text-sm">
            One theme per year, shared by all three editions of that year. Pick a year to edit its song, chorus, verse,
            and growth plan.
          </p>
          {themes?.length ? (
            <div className="rounded-md border">
              <DataTable
                data={sortedThemes}
                columns={columns}
                getRowId={(t) => String(t.year)}
                onRowClick={(t) => setPickedYear(t.year)}
              />
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">No themes yet. Add a year to get started.</p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

/**
 * Keyed by year, so switching years remounts with fresh initial state instead
 * of syncing props into state through an effect.
 */
export function ThemeForm({
  theme,
  saving,
  onSave,
}: {
  theme: YearlyTheme
  saving: boolean
  onSave: (fields: ThemeFields) => void
}) {
  const form = useAppForm({
    defaultValues: {
      songTitle: theme.songTitle,
      songCredit: theme.songCredit,
      chorusLyrics: theme.chorusLyrics,
      tagLyrics: theme.tagLyrics,
      verseText: theme.verseText,
      verseRef: theme.verseRef,
      growthPlan: theme.growthPlan,
    } as ThemeFields,
    onSubmit: ({value}) => onSave(value),
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>{theme.year} Theme</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            void form.handleSubmit()
          }}
        >
          <p className="text-muted-foreground text-sm">
            Shared by all three {theme.year} editions. Editing it changes every one of them.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <form.AppField name="songTitle">{(f) => <f.TextField label="Theme song" />}</form.AppField>
            <form.AppField name="songCredit">
              {(f) => <f.TextField label="Credit" placeholder="Words &amp; Music by …" />}
            </form.AppField>
          </div>
          <form.AppField name="chorusLyrics">{(f) => <f.TextareaField label="Chorus" rows={5} />}</form.AppField>
          <form.AppField name="tagLyrics">{(f) => <f.TextareaField label="Tag" rows={3} />}</form.AppField>
          <form.AppField name="verseText">{(f) => <f.TextareaField label="Theme verse" rows={2} />}</form.AppField>
          <form.AppField name="verseRef">
            {(f) => <f.TextField label="Verse reference" placeholder="Philippians 4:4" className="max-w-xs" />}
          </form.AppField>
          <form.AppField name="growthPlan">
            {(f) => (
              <f.TextareaField
                label="Growth plan"
                description={`Prints after "Our growth plan for the year ${theme.year} will be:". Inline markup: *bold*, __italic__, _underline_.`}
                rows={4}
              />
            )}
          </form.AppField>
          <Button type="submit" disabled={saving}>
            Save {theme.year} theme
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
