import { Info } from 'lucide-react'
import { RangeSliderField } from '@/components/molecules/range-slider-field'
import { Field, FieldGroup } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

export function ModelRetrievalForm({ formData, onChange }) {
  const stopValue = Array.isArray(formData.stop)
    ? formData.stop.join(', ')
    : (formData.stop ?? '')

  return (
    <FieldGroup className="space-y-4">
      <RangeSliderField
        id="n_ctx"
        label="Jendela Konteks (n_ctx)"
        tooltip="Panjang jendela konteks untuk menampung prompt & chunks RAG (0 = default model, atau 128–131072 token)."
        value={formData.n_ctx}
        onChange={onChange}
        min={0}
        max={131072}
        step={128}
        placeholder="4096"
        inputClassName="w-24"
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <RangeSliderField
          id="rope_freq_base"
          label="RoPE Freq Base"
          tooltip="Frekuensi dasar RoPE untuk perluasan konteks panjang (0.0 = default model, maks 10.000.000)."
          value={formData.rope_freq_base}
          onChange={onChange}
          min={0}
          max={10000000}
          step={1000}
          placeholder="0"
          inputClassName="w-28"
        />
        <RangeSliderField
          id="rope_freq_scale"
          label="RoPE Freq Scale"
          tooltip="Faktor skala frekuensi RoPE untuk konteks panjang (0.0 = default model, maks 100.0)."
          value={formData.rope_freq_scale}
          onChange={onChange}
          min={0}
          max={100}
          step={0.1}
          placeholder="0"
          inputClassName="w-24"
        />
      </div>

      <Field>
        <span className="flex items-center gap-x-1.5">
          <Label htmlFor="stop">Stop Sequences</Label>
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
            <TooltipContent>
              Token khusus untuk menghentikan generasi di batas konteks/turn.
              Pisahkan dengan koma (misal: &lt;|im_end|&gt;, &lt;/s&gt;).
            </TooltipContent>
          </Tooltip>
        </span>
        <Input
          id="stop"
          name="stop"
          value={stopValue}
          onChange={onChange}
          placeholder="<|im_end|>, </s>"
        />
      </Field>
    </FieldGroup>
  )
}
