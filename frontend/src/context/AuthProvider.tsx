import { useEffect, useState, type ReactNode } from 'react'
import * as authApi from '../api/authApi'
import { getToken, removeToken, saveToken } from '../api/client'
import { AuthContext } from './AuthContext'

// The only place that knows if the user is logged in. The token itself stays in
// localStorage, so the user is still logged in after reloading the page.
export default function AuthProvider({ children }: { children: ReactNode }) {
  const [isLoggedIn, setIsLoggedIn] = useState(() => Boolean(getToken()))

  // The browser sends a "storage" event when another tab changes localStorage,
  // so logging in or out in one tab also updates the others
  useEffect(() => {
    const handleStorage = () => setIsLoggedIn(Boolean(getToken()))
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  const login = async (email: string, password: string) => {
    const data = await authApi.login(email, password)
    saveToken(data.token)
    setIsLoggedIn(true)
  }

  const register = async (name: string, email: string, password: string) => {
    // The backend logs the new user in right away by returning a token
    const data = await authApi.register(name, email, password)
    saveToken(data.token)
    setIsLoggedIn(true)
  }

  const logout = () => {
    removeToken()
    setIsLoggedIn(false)
  }

  return (
    <AuthContext value={{ isLoggedIn, login, register, logout }}>{children}</AuthContext>
  )
}
