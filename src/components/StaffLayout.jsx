import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom'
import { ROLE_HOME, ROLE_LABEL, useAuth } from '../lib/auth'
import { useSettings } from '../lib/settings'
import { Spinner } from './ui'

export const NAV = [
  { to: '/staff/order', label: '📝 Take Order', roles: ['admin', 'waiter', 'cashier'] },
  { to: '/staff/kitchen', label: '👨‍🍳 Kitchen', roles: ['admin', 'chef', 'waiter', 'cashier'] },
  { to: '/staff/cashier', label: '💵 Cashier', roles: ['admin', 'cashier'] },
  { to: '/staff/admin', label: '⚙️ Admin', roles: ['admin'] },
]

export function canOpen(role, path) {
  const n = NAV.find((x) => path.startsWith(x.to))
  return !n || n.roles.includes(role)
}

export default function StaffLayout() {
  const { user, profile, role, loading, signOut } = useAuth()
  const { settings } = useSettings()
  const loc = useLocation()

  if (loading || (user && !profile)) return <Spinner />
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />

  if (role === 'none') {
    return (
      <div className="login-wrap">
        <div className="card login-card center">
          <h2>Waiting for access</h2>
          <p className="muted">You are logged in as <b>{user.email}</b>, but the admin has not given you a role yet.</p>
          <p className="small muted">Ask the admin to open <b>Admin → Staff</b> and choose your role.</p>
          <button className="btn" onClick={signOut}>Log out</button>
        </div>
      </div>
    )
  }

  if (loc.pathname === '/staff' || loc.pathname === '/staff/') return <Navigate to={ROLE_HOME[role]} replace />
  if (!canOpen(role, loc.pathname)) return <Navigate to={ROLE_HOME[role]} replace />

  return (
    <>
      <header className="s-top no-print">
        <div className="s-top-inner">
          <div className="brand">{settings.cafe_name.replace(/cafe/i, '')}<span>{/cafe/i.test(settings.cafe_name) ? 'CAFE' : ''}</span></div>
          <nav className="s-nav">
            {NAV.filter((n) => n.roles.includes(role)).map((n) => (
              <NavLink key={n.to} to={n.to}>{n.label}</NavLink>
            ))}
          </nav>
          <div className="s-user">
            <span className="who">{profile?.full_name || user.email} · <b>{ROLE_LABEL[role]}</b></span>
            <button className="btn btn-sm" onClick={signOut}>Log out</button>
          </div>
        </div>
      </header>
      <main className="s-main">
        <Outlet />
      </main>
    </>
  )
}
