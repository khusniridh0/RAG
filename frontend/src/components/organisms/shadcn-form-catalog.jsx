import { useState } from 'react'
import { CatalogCardList } from '@/components/molecules/catalog-card-list'
import { BoldIcon, ItalicIcon, SearchIcon, UnderlineIcon } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@/components/ui/combobox'
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group'
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from '@/components/ui/input-otp'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Toggle } from '@/components/ui/toggle'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { MOCK_MODELS } from '@/constants/mock-shadcn-data'

function ComboboxPreview() {
  const [selectedModel, setSelectedModel] = useState(MOCK_MODELS[0])

  return (
    <Combobox
      items={MOCK_MODELS}
      value={selectedModel}
      onValueChange={setSelectedModel}
      itemToStringLabel={(item) => item?.label ?? ''}
    >
      <ComboboxInput placeholder="Pilih model..." showClear />
      <ComboboxContent>
        <ComboboxEmpty>Model tidak ditemukan.</ComboboxEmpty>
        <ComboboxList>
          {(item) => (
            <ComboboxItem key={item.id} value={item}>
              {item.label}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}

function SliderPreview() {
  const [sliderValue, setSliderValue] = useState([0.7])

  return (
    <div className="space-y-2">
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>Temperature</span>
        <span className="tabular-nums">{sliderValue[0]}</span>
      </div>
      <Slider
        value={sliderValue}
        onValueChange={setSliderValue}
        min={0}
        max={1}
        step={0.1}
      />
    </div>
  )
}

function SwitchPreview() {
  const [isStreaming, setIsStreaming] = useState(true)

  return (
    <div className="flex items-center justify-between gap-2">
      <Label htmlFor="stream-switch" className="text-xs">
        Aktifkan streaming token
      </Label>
      <Switch
        id="stream-switch"
        checked={isStreaming}
        onCheckedChange={setIsStreaming}
      />
    </div>
  )
}

const SHADCN_FORM_ITEMS = [
  {
    id: 'checkbox',
    title: 'Checkbox',
    category: 'Form & Input',
    description: 'Pilihan centang tunggal atau grup opsi.',
    render: () => (
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Checkbox id="chk-cite" defaultChecked />
          <Label htmlFor="chk-cite" className="text-xs">Sertakan sitasi sumber</Label>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id="chk-rerank" />
          <Label htmlFor="chk-rerank" className="text-xs">Gunakan cross-encoder reranker</Label>
        </div>
      </div>
    ),
  },
  {
    id: 'combobox',
    title: 'Combobox',
    category: 'Form & Input',
    description: 'Input autocomplete dengan daftar pilihan.',
    render: () => <ComboboxPreview />,
  },
  {
    id: 'field',
    title: 'Field',
    category: 'Form & Input',
    description: 'Komposisi label, kontrol input, dan deskripsi.',
    render: () => (
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="field-index">Nama Index</FieldLabel>
          <FieldContent>
            <Input id="field-index" defaultValue="rag_knowledge_v1" />
            <FieldDescription>Gunakan huruf kecil dan underscore.</FieldDescription>
          </FieldContent>
        </Field>
      </FieldGroup>
    ),
  },
  {
    id: 'input',
    title: 'Input',
    category: 'Form & Input',
    description: 'Text input standar untuk form.',
    render: () => <Input type="text" placeholder="Masukkan kata kunci pencarian..." />,
  },
  {
    id: 'input-group',
    title: 'Input Group',
    category: 'Form & Input',
    description: 'Input dengan addon ikon dan tombol aksi.',
    render: () => (
      <InputGroup>
        <InputGroupAddon align="inline-start">
          <SearchIcon className="size-3.5" />
        </InputGroupAddon>
        <InputGroupInput placeholder="Cari di vector store..." />
        <InputGroupAddon align="inline-end">
          <InputGroupButton size="xs">Cari</InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    ),
  },
  {
    id: 'input-otp',
    title: 'Input OTP',
    category: 'Form & Input',
    description: 'Input kode verifikasi digit terpisah.',
    render: () => (
      <InputOTP maxLength={6} defaultValue="482910">
        <InputOTPGroup>
          <InputOTPSlot index={0} />
          <InputOTPSlot index={1} />
          <InputOTPSlot index={2} />
        </InputOTPGroup>
        <InputOTPSeparator />
        <InputOTPGroup>
          <InputOTPSlot index={3} />
          <InputOTPSlot index={4} />
          <InputOTPSlot index={5} />
        </InputOTPGroup>
      </InputOTP>
    ),
  },
  {
    id: 'label',
    title: 'Label',
    category: 'Form & Input',
    description: 'Label aksesibel yang terhubung dengan kontrol.',
    render: () => (
      <div className="space-y-1.5">
        <Label htmlFor="lbl-endpoint">Endpoint RAG</Label>
        <Input id="lbl-endpoint" defaultValue="https://api.example.local/v1/query" />
      </div>
    ),
  },
  {
    id: 'native-select',
    title: 'Native Select',
    category: 'Form & Input',
    description: 'Elemen select HTML native yang mengikuti design token.',
    render: () => (
      <NativeSelect defaultValue="hybrid">
        <NativeSelectOption value="hybrid">Hybrid Search</NativeSelectOption>
        <NativeSelectOption value="vector">Vector Only</NativeSelectOption>
        <NativeSelectOption value="bm25">Keyword BM25</NativeSelectOption>
      </NativeSelect>
    ),
  },
  {
    id: 'radio-group',
    title: 'Radio Group',
    category: 'Form & Input',
    description: 'Pilihan eksklusif satu dari beberapa opsi.',
    render: () => (
      <RadioGroup defaultValue="balanced">
        <div className="flex items-center gap-2">
          <RadioGroupItem value="fast" id="rg-fast" />
          <Label htmlFor="rg-fast" className="text-xs">Cepat (top_k=3)</Label>
        </div>
        <div className="flex items-center gap-2">
          <RadioGroupItem value="balanced" id="rg-balanced" />
          <Label htmlFor="rg-balanced" className="text-xs">Seimbang (top_k=6)</Label>
        </div>
      </RadioGroup>
    ),
  },
  {
    id: 'select',
    title: 'Select',
    category: 'Form & Input',
    description: 'Dropdown select kustom berbasis Base UI.',
    render: () => (
      <Select defaultValue="gemini">
        <SelectTrigger className="w-full">
          <SelectValue placeholder="Pilih model" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="gemini">Gemini 2.5 Pro</SelectItem>
          <SelectItem value="claude">Claude 3.7 Sonnet</SelectItem>
          <SelectItem value="gpt">GPT-4o</SelectItem>
        </SelectContent>
      </Select>
    ),
  },
  {
    id: 'slider',
    title: 'Slider',
    category: 'Form & Input',
    description: 'Kontrol rentang nilai numerik.',
    render: () => <SliderPreview />,
  },
  {
    id: 'switch',
    title: 'Switch',
    category: 'Form & Input',
    description: 'Sakelar aktif/nonaktif.',
    render: () => <SwitchPreview />,
  },
  {
    id: 'textarea',
    title: 'Textarea',
    category: 'Form & Input',
    description: 'Input teks multi-baris untuk prompt atau system instruction.',
    render: () => (
      <Textarea
        rows={3}
        placeholder="Tulis system prompt untuk asisten RAG..."
      />
    ),
  },
  {
    id: 'toggle',
    title: 'Toggle',
    category: 'Form & Input',
    description: 'Tombol dua status (aktif/nonaktif).',
    render: () => (
      <div className="flex items-center gap-2">
        <Toggle variant="outline" aria-label="Tebal" defaultPressed>
          <BoldIcon className="size-3.5" />
        </Toggle>
        <Toggle variant="outline" aria-label="Miring">
          <ItalicIcon className="size-3.5" />
        </Toggle>
      </div>
    ),
  },
  {
    id: 'toggle-group',
    title: 'Toggle Group',
    category: 'Form & Input',
    description: 'Grup tombol toggle untuk beberapa opsi.',
    render: () => (
      <ToggleGroup defaultValue={['bold']} multiple variant="outline">
        <ToggleGroupItem value="bold" aria-label="Bold">
          <BoldIcon className="size-3.5" />
        </ToggleGroupItem>
        <ToggleGroupItem value="italic" aria-label="Italic">
          <ItalicIcon className="size-3.5" />
        </ToggleGroupItem>
        <ToggleGroupItem value="underline" aria-label="Underline">
          <UnderlineIcon className="size-3.5" />
        </ToggleGroupItem>
      </ToggleGroup>
    ),
  },
]

export function ShadcnFormCatalog({ searchQuery, selectedCategory }) {
  return (
    <CatalogCardList
      items={SHADCN_FORM_ITEMS}
      searchQuery={searchQuery}
      selectedCategory={selectedCategory}
    />
  )
}
