import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/popover'
import {isEnterKey} from '@/lib/keyboard'
import {cn} from '@/lib/utils'
import {Clock, X} from 'lucide-react'
import * as React from 'react'

const pad2 = (n: number) => String(n).padStart(2, '0')

/**
 * Reads a typed time into `HH:mm` (24-hour), or null. Takes "7:30 PM", "7:30pm", "7p", "19:30", "1930", "730",
 * "7" (7 AM), "noon" and "midnight".
 */
export function parseTimeInput(text: string): string | null {
  const cleaned = text.trim().toLowerCase().replace(/\s+/g, '')
  if (!cleaned) return null
  if (cleaned === 'noon') return '12:00'
  if (cleaned === 'midnight') return '00:00'
  const m = cleaned.match(/^(\d{1,2})(?:[:.]?(\d{2}))?(?::\d{2})?(a|am|p|pm)?$/)
  if (!m) return null
  let h = Number(m[1])
  const min = m[2] ? Number(m[2]) : 0
  const meridiem = m[3]?.[0]
  if (min > 59) return null
  if (meridiem) {
    if (h < 1 || h > 12) return null
    if (meridiem === 'a' && h === 12) h = 0
    if (meridiem === 'p' && h !== 12) h += 12
  } else if (h > 23) return null
  return `${pad2(h)}:${pad2(min)}`
}

/** `HH:mm` → "7:30 PM"; '' for an empty or unreadable value. */
export function formatTime(value: string | null | undefined): string {
  const m = value?.match(/^(\d{1,2}):(\d{2})/)
  if (!m) return ''
  const h = Number(m[1])
  const suffix = h < 12 ? 'AM' : 'PM'
  return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${suffix}`
}

interface TimePickerProps {
  /** `HH:mm` (24-hour, like a native time input), or '' for none. */
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  placeholder?: string
  /** Minutes between the times offered in the list. Any minute can still be typed. */
  step?: number
  id?: string
  name?: string
  disabled?: boolean
  className?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

/**
 * One time of day. Type it ("7:30p", "1930") or pick it from the list; stores `HH:mm`. Use instead of
 * `<input type="time">`, which looks different in every browser.
 */
export function TimePicker({
  value,
  onChange,
  onBlur,
  placeholder = 'Pick a time...',
  step = 15,
  id,
  name,
  disabled,
  className,
  ...aria
}: TimePickerProps) {
  const [open, setOpen] = React.useState(false)
  const [text, setText] = React.useState(() => formatTime(value))
  // Escape resets the text and blurs; blur runs commit before the reset lands, so commit skips once.
  const cancelled = React.useRef(false)

  // Follow the value when it changes from outside (same "state from props" pattern as DatePicker).
  const [lastValue, setLastValue] = React.useState(value)
  if (value !== lastValue) {
    setLastValue(value)
    setText(formatTime(value))
  }

  const options = React.useMemo(() => {
    const list: string[] = []
    for (let t = 0; t < 24 * 60; t += Math.max(1, step)) list.push(`${pad2(Math.floor(t / 60))}:${pad2(t % 60)}`)
    return list
  }, [step])

  const commit = () => {
    if (cancelled.current) {
      cancelled.current = false
      onBlur?.()
      return
    }
    const trimmed = text.trim()
    if (trimmed === '') {
      if (value) onChange('')
    } else {
      const parsed = parseTimeInput(trimmed)
      if (parsed) {
        if (parsed !== value) onChange(parsed)
        setText(formatTime(parsed))
      } else {
        setText(formatTime(value))
      }
    }
    onBlur?.()
  }

  const pick = (next: string) => {
    onChange(next)
    setText(formatTime(next))
    setOpen(false)
    onBlur?.()
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div className={cn('relative', className)}>
        <input
          {...aria}
          id={id}
          name={name}
          type="text"
          inputMode="text"
          autoComplete="off"
          disabled={disabled}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (isEnterKey(e)) {
              e.preventDefault()
              ;(e.target as HTMLInputElement).blur()
            } else if (e.key === 'Escape') {
              cancelled.current = true
              setText(formatTime(value))
              ;(e.target as HTMLInputElement).blur()
            }
          }}
          placeholder={placeholder}
          className="h-9 w-full min-w-0 rounded-3xl border border-transparent bg-field pl-3 pr-16 py-1 text-sm transition-[color,box-shadow,background-color] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20"
        />
        <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
          {value && !disabled && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick('')}
              className="rounded-sm p-1 text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label="Clear time"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <PopoverTrigger asChild disabled={disabled}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              className="rounded-sm p-1 text-muted-foreground hover:text-foreground cursor-pointer disabled:cursor-default"
              aria-label="Choose a time"
            >
              <Clock className="h-4 w-4" />
            </button>
          </PopoverTrigger>
        </div>
      </div>
      <PopoverContent className="w-36 p-1" align="end">
        <div
          role="listbox"
          aria-label="Times"
          className="relative max-h-64 overflow-y-auto"
          // Open with the chosen time (or 8 AM when none is set) in the middle of the list.
          ref={(list) => {
            const anchor = list?.querySelector<HTMLElement>('[data-anchor]')
            if (list && anchor) list.scrollTop = anchor.offsetTop - list.clientHeight / 2 + anchor.offsetHeight / 2
          }}
        >
          {options.map((o) => {
            const selected = o === value
            return (
              <button
                key={o}
                type="button"
                role="option"
                aria-selected={selected}
                data-anchor={selected || (!value && o === '08:00') ? '' : undefined}
                onClick={() => pick(o)}
                className={cn(
                  'w-full rounded-md px-2 py-1.5 text-left text-sm cursor-pointer hover:bg-muted',
                  selected && 'bg-primary text-primary-foreground hover:bg-primary/90',
                )}
              >
                {formatTime(o)}
              </button>
            )
          })}
        </div>
      </PopoverContent>
    </Popover>
  )
}
