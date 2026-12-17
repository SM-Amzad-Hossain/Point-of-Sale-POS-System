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
import { Purchases } from './pages/Purchases'
import { PurchaseReturns } from './pages/PurchaseReturns'
import { SupplierPayments } from './pages/SupplierPayments'
import { StockOverview } from './pages/StockOverview'
import { StockTransfers } from './pages/StockTransfers'
import { DamageEntries } from './pages/DamageEntries'
import { StockCounts } from './pages/StockCounts'
import { PosTerminal } from './pages/PosTerminal'
import { Sales } from './pages/Sales'
import { SalesReturns } from './pages/SalesReturns'
import { CustomerCollections } from './pages/CustomerCollections'
import { ChartOfAccounts } from './pages/ChartOfAccounts'
import { JournalVouchers } from './pages/JournalVouchers'
import { BankAndCash } from './pages/BankAndCash'
import { Expenses } from './pages/Expenses'
import { OtherIncome } from './pages/OtherIncome'
import { FinancialReports } from './pages/FinancialReports'
import { SalesReport } from './pages/reports/SalesReport'
import { PurchaseReport } from './pages/reports/PurchaseReport'
import { StockReport } from './pages/reports/StockReport'
import { CashReport } from './pages/reports/CashReport'
import { StatementsReport } from './pages/reports/StatementsReport'
import { SiteLayout } from './pages/site/SiteLayout'
import { SiteHome } from './pages/site/SiteHome'
import { SiteNotices, SiteNoticeDetail } from './pages/site/SiteNotices'
import { SiteEvents, SiteEventDetail } from './pages/site/SiteEvents'
import { SiteGallery, SiteAlbum } from './pages/site/SiteGallery'
import { SiteTeam } from './pages/site/SiteTeam'
import { SiteContact } from './pages/site/SiteContact'
import { WebsiteContent } from './pages/website/WebsiteContent'
import { WebsiteInbox } from './pages/website/WebsiteInbox'
import { WebsiteNotifications } from './pages/website/WebsiteNotifications'
import { BackupExports } from './pages/website/BackupExports'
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

      <Route path="/site" element={<SiteLayout />}>
        <Route index element={<SiteHome />} />
        <Route path="notices" element={<SiteNotices />} />
        <Route path="notices/:slug" element={<SiteNoticeDetail />} />
        <Route path="events" element={<SiteEvents />} />
        <Route path="events/:slug" element={<SiteEventDetail />} />
        <Route path="gallery" element={<SiteGallery />} />
        <Route path="gallery/:slug" element={<SiteAlbum />} />
        <Route path="team" element={<SiteTeam />} />
        <Route path="contact" element={<SiteContact />} />
        <Route path="*" element={<NotFound />} />
      </Route>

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

          <Route
            path="pos"
            element={
              <RequireModule module="pos">
                <PosTerminal />
              </RequireModule>
            }
          />
          <Route
            path="sales"
            element={
              <RequireModule module="sales">
                <Sales />
              </RequireModule>
            }
          />
          <Route
            path="sales/returns"
            element={
              <RequireModule module="sales">
                <SalesReturns />
              </RequireModule>
            }
          />
          <Route
            path="sales/collections"
            element={
              <RequireModule module="sales">
                <CustomerCollections />
              </RequireModule>
            }
          />

          <Route
            path="purchases"
            element={
              <RequireModule module="purchases">
                <Purchases />
              </RequireModule>
            }
          />
          <Route
            path="purchases/payments"
            element={
              <RequireModule module="purchases">
                <SupplierPayments />
              </RequireModule>
            }
          />
          <Route
            path="purchases/returns"
            element={
              <RequireModule module="purchases">
                <PurchaseReturns />
              </RequireModule>
            }
          />
          <Route
            path="inventory"
            element={
              <RequireModule module="inventory">
                <StockOverview />
              </RequireModule>
            }
          />
          <Route
            path="inventory/transfers"
            element={
              <RequireModule module="inventory">
                <StockTransfers />
              </RequireModule>
            }
          />
          <Route
            path="inventory/damages"
            element={
              <RequireModule module="inventory">
                <DamageEntries />
              </RequireModule>
            }
          />
          <Route
            path="inventory/counts"
            element={
              <RequireModule module="inventory">
                <StockCounts />
              </RequireModule>
            }
          />

          <Route
            path="accounts"
            element={
              <RequireModule module="accounts">
                <ChartOfAccounts />
              </RequireModule>
            }
          />
          <Route
            path="accounts/journal"
            element={
              <RequireModule module="accounts">
                <JournalVouchers />
              </RequireModule>
            }
          />
          <Route
            path="accounts/expenses"
            element={
              <RequireModule module="accounts">
                <Expenses />
              </RequireModule>
            }
          />
          <Route
            path="accounts/income"
            element={
              <RequireModule module="accounts">
                <OtherIncome />
              </RequireModule>
            }
          />
          <Route
            path="accounts/banks"
            element={
              <RequireModule module="accounts">
                <BankAndCash />
              </RequireModule>
            }
          />
          <Route
            path="accounts/reports"
            element={
              <RequireModule module="accounts">
                <FinancialReports />
              </RequireModule>
            }
          />

          <Route
            path="reports"
            element={
              <RequireModule module="reports">
                <SalesReport />
              </RequireModule>
            }
          />
          <Route
            path="reports/purchases"
            element={
              <RequireModule module="reports">
                <PurchaseReport />
              </RequireModule>
            }
          />
          <Route
            path="reports/stock"
            element={
              <RequireModule module="reports">
                <StockReport />
              </RequireModule>
            }
          />
          <Route
            path="reports/cash"
            element={
              <RequireModule module="reports">
                <CashReport />
              </RequireModule>
            }
          />
          <Route
            path="reports/statements"
            element={
              <RequireModule module="reports">
                <StatementsReport />
              </RequireModule>
            }
          />

          <Route
            path="backup"
            element={
              <RequireModule module="settings">
                <BackupExports />
              </RequireModule>
            }
          />
          <Route
            path="website"
            element={
              <RequireModule module="website">
                <WebsiteContent />
              </RequireModule>
            }
          />
          <Route
            path="website/messages"
            element={
              <RequireModule module="website">
                <WebsiteInbox />
              </RequireModule>
            }
          />
          <Route
            path="website/notifications"
            element={
              <RequireModule module="website">
                <WebsiteNotifications />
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
