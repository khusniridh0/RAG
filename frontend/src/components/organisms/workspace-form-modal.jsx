import { useState } from 'react'
import { Folder } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from '@/components/ui/combobox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NOTEBOOK_ICONS } from '@/constants/dashboard-nav'

function WorkspaceFormBody({ workspace, isSubmitting, onClose, onSubmit }) {
  const isEditing = Boolean(workspace)
  const [formData, setFormData] = useState({
    name: workspace?.name || '',
    icon: workspace?.icon || NOTEBOOK_ICONS[0]?.value || 'Folder',
  })

  const previewIconEntry = NOTEBOOK_ICONS.find((item) => item.value === formData.icon)

  const handleChange = (event) => {
    const { name, value } = event.target
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  const handleFormSubmit = async (event) => {
    event.preventDefault()
    if (!formData.name.trim() || isSubmitting) return
    await onSubmit({
      name: formData.name,
      icon: formData.icon,
    })
  }

  return (
    <form onSubmit={handleFormSubmit}>
      <DialogHeader>
        <DialogTitle>{isEditing ? 'Ubah Ruang Kerja' : 'Buat Ruang Kerja'}</DialogTitle>
        <DialogDescription className="mb-4">
          {isEditing
            ? 'Perbarui nama atau ikon ruang kerja Anda.'
            : 'Buat ruang kerja Retrieval Augmented Generation Anda.'}
        </DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="workspace_name">Nama Ruang Kerja</FieldLabel>
          <Input
            id="workspace_name"
            name="name"
            type="text"
            minLength={1}
            maxLength={100}
            placeholder="Mis. HR Knowledge Base"
            value={formData.name}
            onChange={handleChange}
            required
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="icons">Pilih Ikon</FieldLabel>
          <Combobox
            items={NOTEBOOK_ICONS}
            value={
              NOTEBOOK_ICONS.find((item) => item.value === formData.icon) ||
              NOTEBOOK_ICONS[0]
            }
            itemToStringLabel={(item) => item?.value ?? ''}
            onValueChange={(value) => {
              if (value?.value) {
                setFormData((prev) => ({ ...prev, icon: value.value }))
              }
            }}
          >
            <ComboboxTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  className="w-full justify-between font-normal"
                />
              }
            >
              <ComboboxValue />
            </ComboboxTrigger>
            <ComboboxContent>
              <ComboboxInput showTrigger={false} placeholder="Cari ikon..." />
              <ComboboxEmpty>Ikon tidak ditemukan.</ComboboxEmpty>
              <ComboboxList>
                {(item) => (
                  <ComboboxItem key={item.value} value={item}>
                    {item.value}
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
        </Field>
        <FieldSeparator className="**:data-[slot=field-separator-content]:bg-card">
          Pratinjau
        </FieldSeparator>
        <Field>
          <div className="flex gap-2">
            <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
              {previewIconEntry ? (
                <previewIconEntry.Icon className="size-4" />
              ) : (
                <Folder className="size-4" />
              )}
            </div>
            <div className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-medium">
                {formData.name || 'Nama Ruang Kerja'}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                Ruang Kerja
              </span>
            </div>
          </div>
        </Field>
        <FieldSeparator />
        <DialogFooter>
          <Button
            className="flex-1"
            variant="secondary"
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
          >
            Tutup
          </Button>
          <Button
            className="flex-1"
            type="submit"
            disabled={isSubmitting || !formData.name.trim()}
          >
            {isSubmitting ? 'Menyimpan...' : isEditing ? 'Simpan' : 'Buat'}
          </Button>
        </DialogFooter>
      </FieldGroup>
    </form>
  )
}

export function WorkspaceFormModal({
  open,
  onOpenChange,
  workspace = null,
  isSubmitting = false,
  onSubmit,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm" showCloseButton={false}>
        {open ? (
          <WorkspaceFormBody
            key={workspace?.id || 'create'}
            workspace={workspace}
            isSubmitting={isSubmitting}
            onClose={() => onOpenChange(false)}
            onSubmit={onSubmit}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
