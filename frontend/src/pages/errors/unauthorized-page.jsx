import { KeyRound, Lock, ShieldAlert } from 'lucide-react'
import { ErrorPageShell } from '@/components/templates/error-page-shell'

export default function UnauthorizedPage() {
  return (
    <ErrorPageShell
      code="401"
      badgeLabel="Error 401 • Tidak Diizinkan"
      badgeVariant="destructive"
      title="Akses Ditolak"
      description="Sesi autentikasi Anda telah berakhir atau Anda tidak memiliki izin untuk mengakses halaman ini."
      icon={<ShieldAlert className="size-8 stroke-[1.75]" />}
      subIcon={<Lock className="size-3" />}
      iconContainerClassName="border-destructive/20 bg-destructive/10 text-destructive"
      glowPrimaryClassName="bg-destructive/20"
      glowSecondaryClassName="-translate-y-12 translate-x-12 bg-primary/20"
      tipsTitle="Tips Pemecahan Masalah:"
      tipsIcon={<KeyRound className="size-3.5 text-destructive" />}
      tips={[
        'Pastikan sesi autentikasi Anda masih berlaku.',
        'Coba muat ulang halaman jika Anda baru saja memperbarui kredensial.',
        'Hubungi administrator jika Anda merasa seharusnya memiliki akses ke sumber daya ini.',
      ]}
    />
  )
}
