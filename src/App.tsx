import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { FullPageLoader } from './components/ui/Spinner'
import { useAuth } from './context/AuthProvider'
import { can, type ModuleKey } from './lib/permissions'
import { AccessDenied } from './pages/AccessDenied'
import { Activity } from './pages/Activity'
import { BarcodeStudio } from './pages/BarcodeStudio'
import { Branches } from './pages/Branches'
import { Categories } from './pages/Categories'
import { ComingSoon } from './pages/ComingSoon'
import { Customers } from './pages/Customers'
import { Dashboard } from './pages/Dashboard'
import { Login } from './pages/Login'
import { NoAccess } from './pages/NoAccess'
import { NotFound } from './pages/NotFound'
import { Products } from './pages/Products'
import { Profile } from './pages/Profile'
import { Roadmap } from './pages/Roadmap'
import { SettingsBusiness } from './pages/SettingsBusiness'
import { Suppliers } from './pages/Suppliers'
import { Signup } from './pages/Signup'
import { Team } from './pages/Team'
import { allNavItems } from './modules/navigation'

function RequireAuth() {
  const { session, loading, profile } = useAuth()
  if (loading) return <FullPageLoader />
  if (!session) return <Navigate to="/login" replace />
  if (!profile) return <NoAccess />
  return <Outlet />
}

function RequireModule({ module, children }: { module: ModuleKey; children: React.ReactNode }) {
  const { role } = useAuth()
  if (!can(role, module)) return <AccessDenied />
  return <>{children}</>
}

export default function App() {
  const soonRoutes = allNavItems.filter((item) => item.status === 'soon')

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />

      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="roadmap" element={<Roadmap />} />
          <Route path="profile" element={<Profile />} />

          <Route
            path="products"
            element={
              <RequireModule module="catalog">
                <Products />
              </RequireModule>
            }
          />
          <Route
            path="categories"
            element={
              <RequireModule module="catalog">
                <Categories />
              </RequireModule>
            }
          />
          <Route
            path="barcode"
            element={
              <RequireModule module="catalog">
                <BarcodeStudio />
              </RequireModule>
            }
          />
          <Route
            path="customers"
            element={
              <RequireModule module="customers">
                <Customers />
              </RequireModule>
            }
          />
          <Route
            path="suppliers"
            element={
              <RequireModule module="suppliers">
                <Suppliers />
              </RequireModule>
            }
          />

          <Route
            path="settings"
            element={
              <RequireModule module="settings">
                <SettingsBusiness />
              </RequireModule>
            }
          />
          <Route
            path="branches"
            element={
              <RequireModule module="settings">
                <Branches />
              </RequireModule>
            }
          />
          <Route
            path="team"
            element={
              <RequireModule module="team">
                <Team />
              </RequireModule>
            }
          />
          <Route
            path="activity"
            element={
              <RequireModule module="activity">
                <Activity />
              </RequireModule>
            }
          />

          {soonRoutes.map((item) => (
            <Route
              key={item.to}
              path={item.to.replace(/^\//, '')}
              element={
                <RequireModule module={item.module}>
                  <ComingSoon item={item} />
                </RequireModule>
              }
            />
          ))}

          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
    </Routes>
  )
}
