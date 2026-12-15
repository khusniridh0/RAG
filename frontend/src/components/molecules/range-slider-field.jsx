import { Info } from 'lucide-react'
import { NumberInput } from '@/components/atoms/number-input'
import { Field } from '@/components/ui/field'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

export function RangeSliderField({
  id,
  name,
  label,
  tooltip,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  placeholder,
  allowEmpty = false,
  disabled = false,
  inputClassName,
}) {
  const fieldName = name || id
  const parsedValue =
    value === '' || value === null || value === undefined ? NaN : Number(value)
  const rawSliderNum = Number.isNaN(parsedValue) ? min : parsedValue
  const clampedSliderVal = Math.min(max, Math.max(min, rawSliderNum))

  const handleSliderChange = (nextValues) => {
    const nextVal = Array.isArray(nextValues) ? nextValues[0] : nextValues
    if (nextVal === undefined) return
    onChange?.({
      target: {
        name: fieldName,
        id,
        value: nextVal,
        type: 'number',
      },
    })
  }

  return (
    <Field className="gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-x-1.5">
          <Label htmlFor={id} className="truncate">
            {label}
          </Label>
          {tooltip ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Info
                    size={12}
                    color="var(--primary)"
                    className="shrink-0 cursor-pointer"
                  />
                }
              />
              <TooltipContent>{tooltip}</TooltipContent>
            </Tooltip>
          ) : null}
        </span>
        <NumberInput
          id={id}
          name={fieldName}
          value={value ?? ''}
          onChange={onChange}
          min={min}
          max={max}
          step={step}
          allowEmpty={allowEmpty}
          disabled={disabled}
          placeholder={placeholder}
          className={cn('w-24 shrink-0', inputClassName)}
        />
      </div>
      <Slider
        value={[clampedSliderVal]}
        onValueChange={handleSliderChange}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        aria-label={label}
      />
    </Field>
  )
}
