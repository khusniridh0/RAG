import { Info } from 'lucide-react'
import { Field, FieldGroup } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { CHAT_FORMAT_OPTIONS } from '@/constants/model-options'

const DEFAULT_CHAT_FORMAT = '__default__'

export function ModelBasicForm({ formData, onChange, onSelectChange }) {
  const selectHandler = onSelectChange || onChange
  const currentChatFormat = formData.chat_format || DEFAULT_CHAT_FORMAT

  return (
    <FieldGroup className="space-y-3.5">
      <Field>
        <span className="flex items-center gap-x-1.5">
          <Label htmlFor="model_name">Nama Model</Label>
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
              Nama unik untuk profil konfigurasi model dalam workspace aktif (1–100
              karakter).
            </TooltipContent>
          </Tooltip>
        </span>
        <Input
          id="model_name"
          name="name"
          maxLength={100}
          value={formData.name}
          onChange={onChange}
          placeholder="misal: Qwen-2.5-3B-Instruct"
          autoComplete="off"
          required
        />
      </Field>

      <Field>
        <span className="flex items-center gap-x-1.5">
          <Label htmlFor="chat_format">Chat Format</Label>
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
              Override template prompt chat (opsional). Biarkan Default agar
              llama-cpp mendeteksi otomatis dari metadata GGUF.
            </TooltipContent>
          </Tooltip>
        </span>
        <Select
          value={currentChatFormat}
          onValueChange={(val) =>
            selectHandler?.({
              target: {
                name: 'chat_format',
                value: val === DEFAULT_CHAT_FORMAT ? '' : val,
              },
            })
          }
        >
          <SelectTrigger id="chat_format" className="w-full">
            <SelectValue>
              {currentChatFormat === DEFAULT_CHAT_FORMAT
                ? 'Default (Auto)'
                : currentChatFormat}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={DEFAULT_CHAT_FORMAT}>Default (Auto)</SelectItem>
            {CHAT_FORMAT_OPTIONS.map((fmt) => (
              <SelectItem key={fmt} value={fmt}>
                {fmt}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Field>
        <span className="flex items-center gap-x-1.5">
          <Label htmlFor="system_prompt">System Prompt</Label>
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
              Instruksi sistem opsional yang selalu disematkan saat model ini
              digunakan.
            </TooltipContent>
          </Tooltip>
        </span>
        <Textarea
          id="system_prompt"
          name="system_prompt"
          rows={3}
          value={formData.system_prompt ?? ''}
          onChange={onChange}
          placeholder="Opsional: asisten RAG yang menjawab akurat berdasarkan dokumen..."
        />
      </Field>
    </FieldGroup>
  )
}
