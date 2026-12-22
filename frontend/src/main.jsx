import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import './index.css'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'

try {
  window.localStorage.removeItem('finance_app_current_user_id')
  const users = JSON.parse(window.localStorage.getItem('finance_app_users') ?? 'null')
  if (users && typeof users === 'object') {
    let changed = false
    for (const user of Object.values(users)) {
      if (user && typeof user === 'object' && Object.hasOwn(user, 'password')) {
        delete user.password
        changed = true
      }
    }
    if (changed) window.localStorage.setItem('finance_app_users', JSON.stringify(users))
  }
} catch {
  // Legacy storage can be unavailable or malformed.
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
        <Toaster />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
