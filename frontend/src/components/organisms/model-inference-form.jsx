import { Info } from 'lucide-react'
import { NumberInput } from '@/components/atoms/number-input'
import { RangeSliderField } from '@/components/molecules/range-slider-field'
import { Field, FieldGroup } from '@/components/ui/field'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { MIROSTAT_MODE_OPTIONS } from '@/constants/model-options'

const _getMirostatLabel = (mode) => {
  const matched = MIROSTAT_MODE_OPTIONS.find(
    (opt) => opt.value === String(mode ?? 0)
  )
  return matched ? matched.label : String(mode ?? 0)
}

export function ModelInferenceForm({ formData, onChange }) {
  const mirostatMode = Number(formData.mirostat_mode ?? 0)
  const isMirostatActive = mirostatMode !== 0

  return (
    <FieldGroup className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <RangeSliderField
          id="temperature"
          label="Temperatur"
          tooltip="Mengatur tingkat keacakan respons (0.0–2.0). Nilai rendah (0.0–0.2) lebih faktual untuk RAG."
          value={formData.temperature}
          onChange={onChange}
          min={0}
          max={2}
          step={0.05}
          placeholder="0.1"
        />
        <RangeSliderField
          id="max_tokens"
          label="Maksimal Token"
          tooltip="Jumlah maksimal token per respons (1–131072, kosongkan untuk mengikuti n_ctx)."
          value={formData.max_tokens}
          onChange={onChange}
          min={1}
          max={131072}
          step={64}
          allowEmpty
          placeholder="Auto"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <RangeSliderField
          id="top_p"
          label="Top P"
          tooltip="Nucleus sampling: batas probabilitas kumulatif token (0.0–1.0)."
          value={formData.top_p}
          onChange={onChange}
          min={0}
          max={1}
          step={0.05}
          placeholder="0.9"
        />
        <RangeSliderField
          id="top_k"
          label="Top K"
          tooltip="Batas K token dengan probabilitas tertinggi (0–200, 0 = nonaktif)."
          value={formData.top_k}
          onChange={onChange}
          min={0}
          max={200}
          step={1}
          placeholder="40"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <RangeSliderField
          id="min_p"
          label="Min P"
          tooltip="Filter probabilitas relatif minimum terhadap token teratas (0.0–1.0)."
          value={formData.min_p}
          onChange={onChange}
          min={0}
          max={1}
          step={0.05}
          placeholder="0.05"
        />
        <RangeSliderField
          id="repeat_penalty"
          label="Penalti Pengulangan"
          tooltip="Mencegah model mengulang kata/frasa sama (0.0–2.0, 1.0 = nonaktif)."
          value={formData.repeat_penalty}
          onChange={onChange}
          min={0}
          max={2}
          step={0.05}
          placeholder="1.1"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <RangeSliderField
          id="presence_penalty"
          label="Penalti Kehadiran"
          tooltip="Mendorong topik baru berdasarkan token yang sudah muncul (-2.0 hingga 2.0)."
          value={formData.presence_penalty}
          onChange={onChange}
          min={-2}
          max={2}
          step={0.1}
          placeholder="0.0"
        />
        <RangeSliderField
          id="frequency_penalty"
          label="Penalti Frekuensi"
          tooltip="Mengurangi pengulangan proporsional terhadap frekuensi token (-2.0 hingga 2.0)."
          value={formData.frequency_penalty}
          onChange={onChange}
          min={-2}
          max={2}
          step={0.1}
          placeholder="0.0"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <RangeSliderField
          id="typical_p"
          label="Typical P"
          tooltip="Locally typical sampling threshold (0.0–1.0, 1.0 = nonaktif)."
          value={formData.typical_p}
          onChange={onChange}
          min={0}
          max={1}
          step={0.05}
          placeholder="1.0"
        />
        <RangeSliderField
          id="tfs_z"
          label="TFS Z"
          tooltip="Tail-free sampling parameter (0.0–1.0, 1.0 = nonaktif)."
          value={formData.tfs_z}
          onChange={onChange}
          min={0}
          max={1}
          step={0.05}
          placeholder="1.0"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field>
          <span className="flex items-center gap-x-1.5">
            <Label htmlFor="seed">RNG Seed</Label>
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
                Seed generator angka acak (-1 atau kosong = acak, maks
                2.147.483.647).
              </TooltipContent>
            </Tooltip>
          </span>
          <NumberInput
            id="seed"
            name="seed"
            value={formData.seed}
            onChange={onChange}
            min={-1}
            max={2147483647}
            step={1}
            allowEmpty
            placeholder="-1 (Acak)"
          />
        </Field>

        <Field>
          <span className="flex items-center gap-x-1.5">
            <Label htmlFor="mirostat_mode">Mirostat Mode</Label>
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
                Mode sampling Mirostat: 0 = off, 1 = Mirostat v1, 2 = Mirostat v2.
              </TooltipContent>
            </Tooltip>
          </span>
          <Select
            value={String(mirostatMode)}
            onValueChange={(val) =>
              onChange?.({
                target: { name: 'mirostat_mode', value: Number(val) },
              })
            }
          >
            <SelectTrigger id="mirostat_mode" className="w-full">
              <SelectValue>{_getMirostatLabel(mirostatMode)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {MIROSTAT_MODE_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      {isMirostatActive ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <RangeSliderField
            id="mirostat_tau"
            label="Mirostat Tau"
            tooltip="Target entropy Mirostat (0.0–10.0)."
            value={formData.mirostat_tau}
            onChange={onChange}
            min={0}
            max={10}
            step={0.1}
            placeholder="5.0"
          />

          <RangeSliderField
            id="mirostat_eta"
            label="Mirostat Eta"
            tooltip="Learning rate Mirostat (0.0–1.0)."
            value={formData.mirostat_eta}
            onChange={onChange}
            min={0}
            max={1}
            step={0.05}
            placeholder="0.1"
          />
        </div>
      ) : null}
    </FieldGroup>
  )
}
