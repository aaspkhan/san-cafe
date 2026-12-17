import { Link } from 'react-router-dom'
import { useSettings } from '../lib/settings'

export default function Home() {
  const { settings } = useSettings()
  const isCafe = /cafe$/i.test(settings.cafe_name.trim())
  return (
    <div className="home">
      <div>
        <div className="brand">{isCafe ? settings.cafe_name.trim().slice(0, -4) : settings.cafe_name}<span>{isCafe ? 'CAFE' : ''}</span></div>
        <div style={{ opacity: 0.8 }}>{settings.tagline}</div>
        <div className="scan-box">📱</div>
        <h2 style={{ fontSize: 24 }}>Scan the QR code on your table</h2>
        <p style={{ opacity: 0.8, maxWidth: 340, margin: '8px auto 0' }}>See the full menu and order straight to our kitchen. No app needed.</p>
        <p style={{ opacity: 0.7, fontSize: 13, marginTop: 30 }}>
          {settings.address}<br />{settings.phone}
        </p>
        <Link to="/login" style={{ color: 'rgba(255,255,255,.6)', fontSize: 13 }}>Staff login</Link>
      </div>
    </div>
  )
}
