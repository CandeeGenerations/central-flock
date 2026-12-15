import {Button} from '@/components/ui/button'
import * as React from 'react'

interface FilePickerOptions {
  /** The input's `accept`, such as `image/*`, `.csv` or `application/pdf,image/*`. */
  accept?: string
  multiple?: boolean
  /** On a phone, open the camera instead of the library (`environment` = back camera). */
  capture?: 'user' | 'environment'
  /** Called with the picked files; never called with an empty list. */
  onFiles: (files: File[]) => void
}

/**
 * The one hidden `<input type="file">`. Render `input` anywhere in the component and call `open()` from whatever
 * the person clicks (a drop zone, a photo tile). The input is cleared after each pick, so picking the same file
 * again still fires. For a plain button, use `FilePickerButton`.
 */
export function useFilePicker({accept, multiple, capture, onFiles}: FilePickerOptions) {
  const ref = React.useRef<HTMLInputElement>(null)
  const open = React.useCallback(() => ref.current?.click(), [])
  const input = (
    <input
      ref={ref}
      type="file"
      accept={accept}
      multiple={multiple}
      capture={capture}
      className="hidden"
      tabIndex={-1}
      aria-hidden
      onChange={(e) => {
        const files = e.target.files ? [...e.target.files] : []
        e.target.value = ''
        if (files.length) onFiles(files)
      }}
    />
  )
  return {open, input}
}

/** A `Button` that opens the file chooser: `<FilePickerButton accept=".csv" onFiles={...}>Choose CSV</FilePickerButton>`. */
export function FilePickerButton({
  accept,
  multiple,
  capture,
  onFiles,
  onClick,
  type = 'button',
  ...props
}: FilePickerOptions & Omit<React.ComponentProps<typeof Button>, 'asChild'>) {
  const picker = useFilePicker({accept, multiple, capture, onFiles})
  return (
    <>
      {picker.input}
      <Button
        {...props}
        type={type}
        onClick={(e) => {
          onClick?.(e)
          if (!e.defaultPrevented) picker.open()
        }}
      />
    </>
  )
}
