import { createContext, useCallback, useContext, useState } from 'react'

const ToastCtx = createContext(() => {})

export function ToastProvider({ children }) {
  const [items, setItems] = useState([])
  const toast = useCallback((text, type = 'info') => {
    const id = Math.random().toString(36).slice(2)
    setItems((l) => [...l, { id, text, type }])
    setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), type === 'error' ? 5000 : 3000)
  }, [])
  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <div className="toasts no-print">
        {items.map((t) => <div key={t.id} className={`toast ${t.type}`}>{t.text}</div>)}
      </div>
    </ToastCtx.Provider>
  )
}

export const useToast = () => useContext(ToastCtx)
