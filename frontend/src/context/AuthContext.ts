import { createContext, useContext } from 'react'

// Login state and actions shared with the whole app (see AuthProvider.tsx)
export interface AuthContextValue {
  isLoggedIn: boolean
  login: (email: string, password: string) => Promise<void>
  register: (name: string, email: string, password: string) => Promise<void>
  logout: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

// Hook used by the components: const { isLoggedIn, logout } = useAuth()
export const useAuth = () => {
  const auth = useContext(AuthContext)
  if (!auth) {
    throw new Error('useAuth must be used inside <AuthProvider>')
  }
  return auth
}
