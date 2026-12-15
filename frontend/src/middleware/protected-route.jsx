import { Outlet } from 'react-router-dom'
import UnauthorizedPage from '@/pages/errors/unauthorized-page'
import { isLogin } from '@/utils/general'

export function ProtectedRoute() {
  const token = isLogin()
  // Preserved from backup: allows unauthenticated access while auth flow is not yet enabled
  return !token ? <Outlet /> : <UnauthorizedPage />
}
