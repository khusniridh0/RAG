import { ChevronDown, ChevronUp } from 'lucide-react'
import { cn } from '@/lib/utils'

export function NumberInput({
  className,
  value = '',
  onChange,
  onBlur,
  min,
  max,
  step = 1,
  name,
  id,
  disabled = false,
  allowEmpty = false,
  placeholder,
  ...props
}) {
  const isBlank = value === '' || value === null || value === undefined
  const numValue = isBlank ? '' : Number(value)

  const getDecimals = (num) => {
    if (num === '' || Number.isNaN(num)) return 0
    const str = num.toString()
    return str.includes('.') ? str.split('.')[1].length : 0
  }

  const emitValue = (nextVal) => {
    onChange?.({
      target: {
        name: name || id,
        id,
        value: nextVal,
        type: 'number',
      },
    })
  }

  const clampValue = (rawVal) => {
    if (rawVal === '' || rawVal === null || rawVal === undefined) {
      if (allowEmpty) return ''
      return min !== undefined ? Number(min) : 0
    }
    const parsed = Number(rawVal)
    if (Number.isNaN(parsed)) {
      if (allowEmpty) return ''
      return min !== undefined ? Number(min) : 0
    }
    let finalVal = parsed
    if (max !== undefined && finalVal > Number(max)) finalVal = Number(max)
    if (min !== undefined && finalVal < Number(min)) finalVal = Number(min)
    return finalVal
  }

  const updateValue = (nextVal) => emitValue(clampValue(nextVal))

  const handleBlur = (e) => {
    const raw = e.currentTarget.value.trim()
    const clamped = clampValue(raw)
    if (String(clamped) !== String(value ?? '')) {
      emitValue(clamped)
    }
    onBlur?.(e)
  }

  const handleIncrement = () => {
    if (disabled) return
    const current =
      numValue === '' || Number.isNaN(numValue)
        ? min !== undefined
          ? Number(min)
          : 0
        : numValue
    const numStep = Number(step) || 1
    const decimals = Math.max(getDecimals(current), getDecimals(numStep))
    updateValue(parseFloat((current + numStep).toFixed(decimals)))
  }

  const handleDecrement = () => {
    if (disabled) return
    const current =
      numValue === '' || Number.isNaN(numValue)
        ? min !== undefined
          ? Number(min)
          : 0
        : numValue
    const numStep = Number(step) || 1
    const decimals = Math.max(getDecimals(current), getDecimals(numStep))
    updateValue(parseFloat((current - numStep).toFixed(decimals)))
  }

  const handleKeyDown = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) {
      props.onKeyDown?.(e)
      return
    }

    const navigationKeys = [
      'Backspace',
      'Delete',
      'Tab',
      'Escape',
      'Enter',
      'ArrowLeft',
      'ArrowRight',
      'Home',
      'End',
    ]
    if (navigationKeys.includes(e.key)) {
      if (e.key === 'Enter') {
        updateValue(e.currentTarget.value.trim())
      }
      props.onKeyDown?.(e)
      return
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault()
      handleIncrement()
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      handleDecrement()
      return
    }

    if (/^[0-9]$/.test(e.key)) {
      props.onKeyDown?.(e)
      return
    }

    const inputEl = e.currentTarget
    const currentVal = inputEl.value || ''
    const selectionStart = inputEl.selectionStart ?? 0
    const selectionEnd = inputEl.selectionEnd ?? 0
    const selectedText = currentVal.slice(selectionStart, selectionEnd)

    if (e.key === '.') {
      const alreadyHasDot =
        currentVal.includes('.') && !selectedText.includes('.')
      if (alreadyHasDot) {
        e.preventDefault()
        return
      }
      props.onKeyDown?.(e)
      return
    }

    if (e.key === '-') {
      const allowsNegative = min === undefined || Number(min) < 0
      const alreadyHasMinus =
        currentVal.includes('-') && !selectedText.includes('-')
      if (allowsNegative && selectionStart === 0 && !alreadyHasMinus) {
        props.onKeyDown?.(e)
        return
      }
      e.preventDefault()
      return
    }

    e.preventDefault()
  }

  const handlePaste = (e) => {
    const pasteData = e.clipboardData?.getData('text') || ''
    const allowsNegative = min === undefined || Number(min) < 0
    const regex = allowsNegative ? /^-?\d*\.?\d*$/ : /^\d*\.?\d*$/

    if (!regex.test(pasteData.trim())) {
      e.preventDefault()
      const sanitized = pasteData.replace(/[^0-9.-]/g, '')
      if (sanitized && regex.test(sanitized)) {
        emitValue(sanitized)
      }
      return
    }

    props.onPaste?.(e)
  }

  const isAtMax =
    max !== undefined && numValue !== '' && !Number.isNaN(numValue) && numValue >= Number(max)
  const isAtMin =
    min !== undefined && numValue !== '' && !Number.isNaN(numValue) && numValue <= Number(min)

  return (
    <div
      data-slot="number-input-group"
      className={cn(
        'group relative flex h-7 w-full min-w-0 items-center overflow-hidden rounded-md border border-input bg-input/20 transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30 dark:bg-input/30',
        disabled && 'pointer-events-none opacity-50',
        className
      )}
    >
      <input
        type="number"
        data-slot="number-input"
        name={name}
        id={id}
        value={value ?? ''}
        onChange={onChange}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        placeholder={placeholder}
        className="h-full w-full min-w-0 bg-transparent px-2 py-0.5 font-mono text-sm outline-none placeholder:text-muted-foreground md:text-xs/relaxed [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        {...props}
      />
      <div className="flex h-full shrink-0 flex-col border-l border-input/40 select-none">
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled || isAtMax}
          onClick={handleIncrement}
          aria-label="Increase value"
          className="flex flex-1 cursor-pointer items-center justify-center px-1 text-muted-foreground transition-colors hover:bg-primary/20 hover:text-primary active:bg-primary/30 disabled:cursor-not-allowed disabled:opacity-25"
        >
          <ChevronUp className="size-2.5" />
        </button>
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled || isAtMin}
          onClick={handleDecrement}
          aria-label="Decrease value"
          className="flex flex-1 cursor-pointer items-center justify-center border-t border-input/40 px-1 text-muted-foreground transition-colors hover:bg-primary/20 hover:text-primary active:bg-primary/30 disabled:cursor-not-allowed disabled:opacity-25"
        >
          <ChevronDown className="size-2.5" />
        </button>
      </div>
    </div>
  )
}
