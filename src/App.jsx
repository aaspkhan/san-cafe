import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { isDemo } from './lib/supabase'
import { AuthProvider } from './lib/auth'
import { SettingsProvider } from './lib/settings'
import { ToastProvider } from './lib/toast'
import StaffLayout from './components/StaffLayout'
import Home from './pages/Home'
import Customer from './pages/Customer'
import Login from './pages/Login'
import Waiter from './pages/Waiter'
import Kitchen from './pages/Kitchen'
import Cashier from './pages/Cashier'
import Admin from './pages/admin/Admin'

function DemoBanner() {
  return (
    <div className="no-print" style={{ background: '#fff4d6', color: '#7a5600', fontSize: 13, padding: '6px 12px', textAlign: 'center', borderBottom: '1px solid #f0d48a' }}>
      Demo mode · Supabase not connected · sample data only. Staff login: any password, email like <b>admin@x</b>, <b>chef@x</b>, <b>waiter@x</b> or <b>cashier@x</b>
    </div>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <SettingsProvider>
        <AuthProvider>
          <BrowserRouter>
            {isDemo && <DemoBanner />}
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/t/:tableId" element={<Customer />} />
              <Route path="/login" element={<Login />} />
              <Route path="/staff" element={<StaffLayout />}>
                <Route path="order" element={<Waiter />} />
                <Route path="kitchen" element={<Kitchen />} />
                <Route path="cashier" element={<Cashier />} />
                <Route path="admin" element={<Admin />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </SettingsProvider>
    </ToastProvider>
  )
}
