import { ChartAreaInteractive } from '@/components/organisms/chart-area-interactive'
import { DataTable } from '@/components/organisms/data-table'
import { SectionCards } from '@/components/organisms/section-cards'
import dashboardData from '@/constants/dashboard-data.json'

export function AnalyticPage() {
  return (
    <div className="flex h-full flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
      <SectionCards />
      <ChartAreaInteractive />
      <DataTable data={dashboardData} />
    </div>
  )
}
