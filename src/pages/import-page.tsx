import {PageHeader} from '@/components/page-header'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Checkbox} from '@/components/ui/checkbox'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {Label} from '@/components/ui/label'
import {type ImportPreview, executeImport, previewImport} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {useMutation, useQueryClient} from '@tanstack/react-query'
import {CheckCircle, FileText, Upload} from 'lucide-react'
import {useRef, useState} from 'react'
import {toast} from 'sonner'

type PreviewPerson = ImportPreview['people'][number]

const column = dataTableColumns<PreviewPerson>()

const previewColumns = column.columns([
  column.display({id: 'firstName', header: 'First Name', cell: ({row}) => row.original.firstName || '—'}),
  column.display({id: 'lastName', header: 'Last Name', cell: ({row}) => row.original.lastName || '—'}),
  column.display({id: 'phone', header: 'Phone', cell: ({row}) => row.original.phoneDisplay}),
  column.display({
    id: 'e164',
    header: 'Phone (E.164)',
    meta: {cellClassName: 'font-mono text-xs'},
    cell: ({row}) => row.original.phoneNumber,
  }),
  column.display({
    id: 'status',
    header: 'Status',
    cell: ({row}) => {
      const status = row.original.status
      return (
        <Badge variant={status === 'active' ? 'default' : status === 'do_not_contact' ? 'destructive' : 'secondary'}>
          {status === 'do_not_contact' ? 'do not contact' : status}
        </Badge>
      )
    },
  }),
  column.display({
    id: 'groups',
    header: 'Groups',
    meta: {cellClassName: 'max-w-xs truncate text-sm'},
    cell: ({row}) => row.original.groups.join(', '),
  }),
  column.display({
    id: 'duplicate',
    header: 'Duplicate?',
    cell: ({row}) => row.original.isDuplicate && <Badge variant="destructive">Duplicate</Badge>,
  }),
])

export function ImportPage() {
  const queryClient = useQueryClient()
  const fileRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [skipDuplicates, setSkipDuplicates] = useState(true)
  const [importResult, setImportResult] = useState<{
    peopleCreated: number
    peopleUpdated: number
    peopleSkipped: number
    groupsCreated: number
    membershipsCreated: number
  } | null>(null)

  const previewMutation = useMutation({
    mutationFn: previewImport,
    onSuccess: (data) => {
      setPreview(data)
      setImportResult(null)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const executeMutation = useMutation({
    mutationFn: () => {
      if (!preview) throw new Error('No preview data')
      return executeImport(preview.people, skipDuplicates)
    },
    onSuccess: (data) => {
      setImportResult(data)
      queryClient.invalidateQueries({queryKey: queryKeys.people})
      queryClient.invalidateQueries({queryKey: queryKeys.groups})
      toast.success(`Imported ${data.peopleCreated} people, ${data.groupsCreated} groups`)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      const csvData = ev.target?.result as string
      previewMutation.mutate(csvData)
    }
    reader.readAsText(file)
  }

  return (
    <div className="p-4 md:p-6 space-y-6">
      <PageHeader title="Import CSV" />

      {/* Upload area */}
      <Card>
        <CardContent className="pt-6">
          <div
            className="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer hover:border-primary/50 transition-colors"
            onClick={() => fileRef.current?.click()}
          >
            <Upload className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Click to upload a CSV file</p>
            <p className="text-xs text-muted-foreground mt-1">
              Expected columns: Phone Number, First Name, Last Name, Groups, Status
            </p>
          </div>
          <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleFileChange} />
        </CardContent>
      </Card>

      {previewMutation.isPending && <div className="text-center py-8 text-muted-foreground">Parsing CSV...</div>}

      {/* Import result */}
      {importResult && (
        <Card className="border-green-500">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-green-600">
              <CheckCircle className="h-5 w-5" />
              Import Complete
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <div>
                <p className="text-2xl font-bold">{importResult.peopleCreated}</p>
                <p className="text-sm text-muted-foreground">People Created</p>
              </div>
              <div>
                <p className="text-2xl font-bold">{importResult.peopleUpdated}</p>
                <p className="text-sm text-muted-foreground">People Updated</p>
              </div>
              <div>
                <p className="text-2xl font-bold">{importResult.peopleSkipped}</p>
                <p className="text-sm text-muted-foreground">Duplicates Skipped</p>
              </div>
              <div>
                <p className="text-2xl font-bold">{importResult.groupsCreated}</p>
                <p className="text-sm text-muted-foreground">Groups Created</p>
              </div>
              <div>
                <p className="text-2xl font-bold">{importResult.membershipsCreated}</p>
                <p className="text-sm text-muted-foreground">Memberships</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Preview */}
      {preview && !importResult && (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                Preview
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-6">
                <div>
                  <p className="text-2xl font-bold">{preview.totalPeople}</p>
                  <p className="text-sm text-muted-foreground">People</p>
                </div>
                <div>
                  <p className="text-2xl font-bold">{preview.groupCount}</p>
                  <p className="text-sm text-muted-foreground">Groups</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-orange-500">{preview.duplicates}</p>
                  <p className="text-sm text-muted-foreground">Duplicates</p>
                </div>
              </div>

              {preview.uniqueGroups.length > 0 && (
                <div>
                  <Label className="text-sm">Groups to create:</Label>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {preview.uniqueGroups.map((g) => (
                      <Badge key={g} variant="outline">
                        {g}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="border rounded-lg overflow-auto max-h-96">
            <DataTable
              data={preview.people.slice(0, 100)}
              columns={previewColumns}
              rowClassName={(row) => (row.original.isDuplicate ? 'bg-orange-50 dark:bg-orange-950/20' : undefined)}
            />
            {preview.people.length > 100 && (
              <p className="text-center text-sm text-muted-foreground py-2">
                Showing first 100 of {preview.people.length}
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <label className="flex items-center gap-2">
              <Checkbox checked={skipDuplicates} onCheckedChange={(v) => setSkipDuplicates(v === true)} />
              <span className="text-sm">Skip duplicates (same phone number)</span>
            </label>
            <Button size="lg" onClick={() => executeMutation.mutate()} disabled={executeMutation.isPending}>
              {executeMutation.isPending ? 'Importing...' : `Import ${preview.totalPeople} People`}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
