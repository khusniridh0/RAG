import { Info } from 'lucide-react'
import { RangeSliderField } from '@/components/molecules/range-slider-field'
import { Checkbox } from '@/components/ui/checkbox'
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
import { KV_CACHE_TYPES } from '@/constants/model-options'

const DEFAULT_KV_TYPE = '__default__'

const _getKvTypeLabel = (rawValue) => {
  if (rawValue === '' || rawValue === null || rawValue === undefined) {
    return 'Default (Auto)'
  }
  const matched = KV_CACHE_TYPES.find((item) => item.value === String(rawValue))
  return matched ? matched.label : String(rawValue)
}

export function ModelHardwareForm({ formData, onChange, onCheckboxChange }) {
  const handleSelectKvType = (fieldName, val) => {
    onChange?.({
      target: {
        name: fieldName,
        value: val === DEFAULT_KV_TYPE ? '' : Number(val),
      },
    })
  }

  return (
    <FieldGroup className="space-y-4">
      <RangeSliderField
        id="n_batch"
        label="Ukuran Batch"
        tooltip="Jumlah token prompt yang diproses bersamaan (1–4096, default: 512)."
        value={formData.n_batch}
        onChange={onChange}
        min={1}
        max={4096}
        step={32}
        placeholder="512"
        inputClassName="w-24"
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <RangeSliderField
          id="n_threads"
          label="Thread CPU"
          tooltip="Jumlah thread CPU untuk generasi (1–256, kosongkan untuk Auto)."
          value={formData.n_threads}
          onChange={onChange}
          min={1}
          max={256}
          step={1}
          allowEmpty
          placeholder="Auto"
          inputClassName="w-24"
        />
        <RangeSliderField
          id="n_gpu_layers"
          label="Layer GPU"
          tooltip="Jumlah layer ke VRAM GPU (0 = CPU saja, -1 = semua layer, maks 999)."
          value={formData.n_gpu_layers}
          onChange={onChange}
          min={-1}
          max={999}
          step={1}
          placeholder="0"
          inputClassName="w-24"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field>
          <span className="flex items-center gap-x-1.5">
            <Label htmlFor="type_k">KV Cache Type K</Label>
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
                Tipe kuantisasi GGML cache Key (0–42). Kosong/Default memakai
                pengaturan bawaan.
              </TooltipContent>
            </Tooltip>
          </span>
          <Select
            value={
              formData.type_k === '' ||
              formData.type_k === null ||
              formData.type_k === undefined
                ? DEFAULT_KV_TYPE
                : String(formData.type_k)
            }
            onValueChange={(val) => handleSelectKvType('type_k', val)}
          >
            <SelectTrigger id="type_k" className="w-full">
              <SelectValue>{_getKvTypeLabel(formData.type_k)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={DEFAULT_KV_TYPE}>Default (Auto)</SelectItem>
              {KV_CACHE_TYPES.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field>
          <span className="flex items-center gap-x-1.5">
            <Label htmlFor="type_v">KV Cache Type V</Label>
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
                Tipe kuantisasi GGML cache Value (0–42). Kosong/Default memakai
                pengaturan bawaan.
              </TooltipContent>
            </Tooltip>
          </span>
          <Select
            value={
              formData.type_v === '' ||
              formData.type_v === null ||
              formData.type_v === undefined
                ? DEFAULT_KV_TYPE
                : String(formData.type_v)
            }
            onValueChange={(val) => handleSelectKvType('type_v', val)}
          >
            <SelectTrigger id="type_v" className="w-full">
              <SelectValue>{_getKvTypeLabel(formData.type_v)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={DEFAULT_KV_TYPE}>Default (Auto)</SelectItem>
              {KV_CACHE_TYPES.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <div className="space-y-2.5 pt-1">
        <div className="flex items-center gap-2">
          <Checkbox
            id="flash_attn"
            checked={Boolean(formData.flash_attn)}
            onCheckedChange={(val) => onCheckboxChange('flash_attn', val)}
          />
          <span className="flex items-center gap-x-1.5">
            <Label htmlFor="flash_attn" className="cursor-pointer text-xs font-normal">
              <span className="font-medium text-foreground">Flash Attention</span> —
              Hemat memori &amp; percepat perhatian konteks panjang
            </Label>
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
                Mengaktifkan Flash Attention jika didukung oleh perangkat keras Anda.
              </TooltipContent>
            </Tooltip>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Checkbox
            id="use_mmap"
            checked={Boolean(formData.use_mmap)}
            onCheckedChange={(val) => onCheckboxChange('use_mmap', val)}
          />
          <span className="flex items-center gap-x-1.5">
            <Label htmlFor="use_mmap" className="cursor-pointer text-xs font-normal">
              <span className="font-medium text-foreground">
                Pemetaan Memori (mmap)
              </span>{' '}
              — Muat model lebih cepat dari disk
            </Label>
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
                Memetakan file model langsung ke memori virtual OS untuk startup dan
                pemuatan yang lebih cepat.
              </TooltipContent>
            </Tooltip>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Checkbox
            id="use_mlock"
            checked={Boolean(formData.use_mlock)}
            onCheckedChange={(val) => onCheckboxChange('use_mlock', val)}
          />
          <span className="flex items-center gap-x-1.5">
            <Label htmlFor="use_mlock" className="cursor-pointer text-xs font-normal">
              <span className="font-medium text-foreground">Kunci Memori (mlock)</span>{' '}
              — Pertahankan model di RAM agar tidak swap ke disk
            </Label>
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
                Mengunci memori model di RAM fisik untuk mencegah OS melakukan swap
                ke disk, sehingga latensi tetap konsisten.
              </TooltipContent>
            </Tooltip>
          </span>
        </div>
      </div>
    </FieldGroup>
  )
}
