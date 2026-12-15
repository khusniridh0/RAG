import { Compass, FileQuestion, Search } from 'lucide-react'
import { ErrorPageShell } from '@/components/templates/error-page-shell'

export default function NotFoundPage() {
  return (
    <ErrorPageShell
      code="404"
      badgeLabel="Error 404 • Tidak Ditemukan"
      badgeVariant="outline"
      badgeClassName="border-primary/40 bg-primary/5 text-primary"
      title="Halaman Tidak Ditemukan"
      description="Halaman yang Anda cari mungkin telah dihapus, namanya diubah, atau sedang tidak tersedia."
      icon={<Compass className="size-8 animate-pulse stroke-[1.75]" />}
      subIcon={<FileQuestion className="size-3" />}
      iconContainerClassName="border-primary/25 bg-primary/10 text-primary"
      glowPrimaryClassName="bg-primary/20"
      glowSecondaryClassName="translate-y-12 -translate-x-12 bg-chart-1/20"
      tipsTitle="Saran Bermanfaat:"
      tipsIcon={<Search className="size-3.5 text-primary" />}
      tips={[
        'Periksa kembali URL di bilah alamat browser untuk memastikan tidak ada salah ketik.',
        'Jika Anda mengikuti tautan eksternal, tautan tersebut mungkin sudah kedaluwarsa atau rusak.',
        'Kembali ke halaman beranda untuk menjelajahi fitur yang tersedia.',
      ]}
    />
  )
}
