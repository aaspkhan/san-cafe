// safe localStorage (works even in private mode)
export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* ignore */ } },
  del(k) { try { localStorage.removeItem(k) } catch { /* ignore */ } },
}
