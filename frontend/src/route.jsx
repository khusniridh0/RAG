import { useState } from 'react'
import { BrowserRouter, Navigate, Route as RouterRoute, Routes } from 'react-router-dom'
import { CatalogLayout } from '@/components/templates/catalog-layout'
import { DashboardLayout } from '@/components/templates/dashboard-layout'
import { useThemeMode } from '@/hooks/use-theme'
import { ProtectedRoute } from '@/middleware/protected-route'
import { AnalyticPage } from '@/pages/analytic/analytic-page'
import { ChatsPage } from '@/pages/chats/chats-page'
import NotFoundPage from '@/pages/errors/not-found-page'
import { AiElementsCatalogPage } from '@/pages/examples/ai-elements-catalog-page'
import { ShadcnCatalogPage } from '@/pages/examples/shadcn-catalog-page'
import { TypesetCatalogPage } from '@/pages/examples/typeset-catalog-page'
import { ModelPage } from '@/pages/model/model-page'
import { SettingsPage } from '@/pages/settings/settings-page'

export default function Route() {
  const [searchQuery, setSearchQuery] = useState('')
  const { themeMode, isDark, handleToggleTheme } = useThemeMode()

  return (
    <BrowserRouter>
      <Routes>
        <RouterRoute element={<ProtectedRoute />}>
          <RouterRoute
            element={
              <DashboardLayout
                themeMode={themeMode}
                isDark={isDark}
                onToggleTheme={handleToggleTheme}
              />
            }
          >
            <RouterRoute path="/" element={<ChatsPage />} />
            <RouterRoute path="/analytic" element={<AnalyticPage />} />
            <RouterRoute path="/model" element={<ModelPage />} />
            <RouterRoute path="/settings" element={<SettingsPage />} />
          </RouterRoute>
        </RouterRoute>

        <RouterRoute
          path="/examples"
          element={
            <CatalogLayout
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              themeMode={themeMode}
              isDark={isDark}
              onToggleTheme={handleToggleTheme}
            />
          }
        >
          <RouterRoute index element={<Navigate to="/examples/shadcn" replace />} />
          <RouterRoute
            path="shadcn"
            element={<ShadcnCatalogPage searchQuery={searchQuery} />}
          />
          <RouterRoute
            path="ai-elements"
            element={<AiElementsCatalogPage searchQuery={searchQuery} />}
          />
          <RouterRoute
            path="typeset"
            element={<TypesetCatalogPage searchQuery={searchQuery} />}
          />
        </RouterRoute>

        <RouterRoute path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  )
}
