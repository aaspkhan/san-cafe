import { useSearchParams } from 'react-router-dom'
import { useMenu } from '../../lib/useMenu'
import { Spinner } from '../../components/ui'
import { StockPanel } from '../Kitchen'
import { CategoriesAdmin, MenuAdmin } from './MenuAdmin'
import { SalesAdmin, SettingsAdmin, StaffAdmin, TablesAdmin } from './OtherAdmin'

const TABS = [
  ['menu', '🍔 Menu items'],
  ['categories', '🗂️ Categories'],
  ['stock', '📦 Stock'],
  ['tables', '🔳 Tables & QR'],
  ['sales', '📈 Sales'],
  ['staff', '👥 Staff'],
  ['settings', '⚙️ Cafe settings'],
]

export default function Admin() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') || 'menu'
  const { categories, items, loading, reload } = useMenu()

  return (
    <>
      <div className="page-title no-print">
        <h1>Admin</h1>
      </div>
      <div className="seg no-print" style={{ marginBottom: 18 }}>
        {TABS.map(([k, label]) => (
          <button key={k} className={tab === k ? 'active' : ''} onClick={() => setParams({ tab: k })}>{label}</button>
        ))}
      </div>
      {loading ? <Spinner /> : (
        <>
          {tab === 'menu' && <MenuAdmin categories={categories} items={items} reload={reload} />}
          {tab === 'categories' && <CategoriesAdmin categories={categories} items={items} reload={reload} />}
          {tab === 'stock' && (
            <div className="card pad" style={{ maxWidth: 700 }}>
              <p className="small muted" style={{ marginTop: 0 }}>Out-of-stock items show as “Out of stock” on customers’ phones instantly.</p>
              <StockPanel categories={categories} items={items} canEdit onChanged={reload} />
            </div>
          )}
          {tab === 'tables' && <TablesAdmin />}
          {tab === 'sales' && <SalesAdmin />}
          {tab === 'staff' && <StaffAdmin />}
          {tab === 'settings' && <SettingsAdmin />}
        </>
      )}
    </>
  )
}
