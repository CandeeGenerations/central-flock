import {ConfirmDialog} from '@/components/confirm-dialog'
import {useAppForm} from '@/components/form/app-form'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Label} from '@/components/ui/label'
import {ScrollArea} from '@/components/ui/scroll-area'
import {queryKeys} from '@/lib/query-keys'
import {
  type Quote,
  type QuoteCreateInput,
  type QuoteUpdateInput,
  aiTagQuote,
  createQuote,
  updateQuote,
} from '@/lib/quotes-api'
import {useSelector} from '@tanstack/react-form'
import {useMutation, useQueryClient} from '@tanstack/react-query'
import {Sparkles} from 'lucide-react'
import {useState} from 'react'
import {toast} from 'sonner'
import {z} from 'zod'

const quoteSchema = z.object({
  title: z.string().trim().min(1, 'Give the quote a title'),
  author: z.string(),
  capturedBy: z.string(),
  dateDisplay: z.string(),
  summary: z.string().trim().min(1, 'Add a short summary'),
  quoteText: z.string().trim().min(1, 'Paste the quote'),
  tagsRaw: z.string(),
})

interface QuoteFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  quote?: Quote // if provided, edit mode
}

// QuoteFormDialogInner is remounted via `key` whenever the quote or open state changes.
function QuoteFormDialogInner({open, onOpenChange, quote}: QuoteFormDialogProps) {
  const qc = useQueryClient()
  const isEdit = !!quote

  const mutation = useMutation({
    mutationFn: async (input: QuoteCreateInput & QuoteUpdateInput) =>
      isEdit && quote ? updateQuote(quote.id, input) : createQuote(input),
    onSuccess: () => {
      qc.invalidateQueries({queryKey: queryKeys.quotes})
      if (isEdit && quote) qc.invalidateQueries({queryKey: queryKeys.quote(quote.id)})
      toast.success(isEdit ? 'Quote updated' : 'Quote added')
      onOpenChange(false)
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to save quote')
    },
  })

  // Remounting (via key) starts the form from the quote again.
  const form = useAppForm({
    defaultValues: {
      title: quote?.title ?? '',
      author: quote?.author ?? '',
      capturedBy: quote?.capturedBy ?? '',
      dateDisplay: quote?.dateDisplay ?? '',
      summary: quote?.summary ?? '',
      quoteText: quote?.quoteText ?? '',
      tagsRaw: quote?.tags.join(', ') ?? '',
    },
    validators: {onChange: quoteSchema},
    onSubmit: ({value}) => {
      const {tagsRaw, ...fields} = value
      const tags = tagsRaw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
      return mutation.mutateAsync({...fields, tags}).catch(() => {})
    },
  })
  const quoteText = useSelector(form.store, (s) => s.values.quoteText)

  const [aiConfirmOpen, setAiConfirmOpen] = useState(false)

  const aiMutation = useMutation({
    mutationFn: () => aiTagQuote(form.getFieldValue('quoteText')),
    onSuccess: (result) => {
      form.setFieldValue('summary', result.summary)
      form.setFieldValue('tagsRaw', result.tags.join(', '))
      toast.success('AI tags applied')
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'AI tagging failed'),
  })

  const requestAiTags = () => {
    if (form.getFieldValue('tagsRaw').trim().length > 0) {
      setAiConfirmOpen(true)
    } else {
      aiMutation.mutate()
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{isEdit ? 'Edit Quote' : 'Add Quote'}</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[70vh] pr-4">
            <form
              id="quote-form-inner"
              onSubmit={(e) => {
                e.preventDefault()
                void form.handleSubmit()
              }}
              className="space-y-4 py-2"
            >
              <form.AppField name="title">
                {(f) => <f.TextField id="qf-title" label="Title *" placeholder="Quote title" />}
              </form.AppField>
              <div className="grid grid-cols-2 gap-4">
                <form.AppField name="author">
                  {(f) => <f.TextField id="qf-author" label="Author" placeholder="Cited author" />}
                </form.AppField>
                <form.AppField name="capturedBy">
                  {(f) => <f.TextField id="qf-captured-by" label="Captured By" placeholder="e.g. Tyler Candee" />}
                </form.AppField>
              </div>
              <form.AppField name="dateDisplay">
                {(f) => <f.TextField id="qf-date" label="Date" placeholder="e.g. Apr 13, 2026" />}
              </form.AppField>
              <form.AppField name="summary">
                {(f) => (
                  <f.TextareaField
                    id="qf-summary"
                    label="Summary *"
                    placeholder="Brief summary of the quote's theme"
                    rows={3}
                  />
                )}
              </form.AppField>
              <form.AppField name="quoteText">
                {(f) => (
                  <f.TextareaField
                    id="qf-text"
                    label="Quote Text *"
                    placeholder={`The quote body...\n◇ Author Name`}
                    rows={6}
                    className="font-mono text-sm"
                  />
                )}
              </form.AppField>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="qf-tags">Tags</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-xs"
                    disabled={aiMutation.isPending || !quoteText.trim()}
                    onClick={requestAiTags}
                  >
                    <Sparkles className="h-3 w-3 mr-1" />
                    {aiMutation.isPending ? 'Generating…' : 'AI Tags'}
                  </Button>
                </div>
                <form.AppField name="tagsRaw">
                  {(f) => <f.TextField id="qf-tags" placeholder="Comma-separated: Faith, Prayer, Wisdom" />}
                </form.AppField>
              </div>
            </form>
          </ScrollArea>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <form.AppForm>
              <form.SubmitButton form="quote-form-inner">{isEdit ? 'Save Changes' : 'Add Quote'}</form.SubmitButton>
            </form.AppForm>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={aiConfirmOpen}
        onOpenChange={setAiConfirmOpen}
        title="Overwrite existing tags?"
        description="This quote already has tags. Applying AI tags will replace the summary and overwrite them."
        confirmLabel="Generate & Overwrite"
        variant="destructive"
        loading={aiMutation.isPending}
        onConfirm={() => aiMutation.mutate()}
      />
    </>
  )
}

// Wrapper that forces remount when quote or open changes, resetting form state cleanly.
export function QuoteFormDialog(props: QuoteFormDialogProps) {
  const key = props.quote ? `edit-${props.quote.id}` : 'add'
  return <QuoteFormDialogInner key={key} {...props} />
}
