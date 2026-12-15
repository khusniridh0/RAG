import { useEffect, useReducer } from 'react'
import { jwtDecode } from 'jwt-decode'
import { AuthContext } from '@/contexts/auth-store'
import { cache, clearCache, getCache } from '@/utils/general'

const EMPTY_USER = {
  avatar_url: '',
  full_name: '',
  email: '',
  username: '',
}

const BASE_STATE = {
  theme: 'system',
  token: '',
  authentication: EMPTY_USER,
}

const _initAuthState = () => {
  const savedTheme = getCache('theme') || 'system'
  const rawToken = getCache('token')
  const cachedUser = getCache('authentication', true)

  if (!rawToken) {
    return { ...BASE_STATE, theme: savedTheme }
  }

  try {
    let cleanToken = rawToken
    try {
      const parsed = JSON.parse(rawToken)
      if (typeof parsed === 'string') cleanToken = parsed
    } catch {
      // keep raw token string
    }

    const decoded = jwtDecode(cleanToken)
    if (decoded?.exp && decoded.exp * 1000 < Date.now()) {
      clearCache('token')
      clearCache('authentication')
      return { ...BASE_STATE, theme: savedTheme }
    }

    const { avatar_url = '', full_name = '', email = '', username = '' } =
      cachedUser || {}

    return {
      theme: savedTheme,
      token: cleanToken,
      authentication: { avatar_url, full_name, email, username },
    }
  } catch {
    clearCache('token')
    clearCache('authentication')
    return { ...BASE_STATE, theme: savedTheme }
  }
}

const _authReducer = (state, action) => {
  switch (action.type) {
    case 'THEME':
      return { ...state, theme: action.payload }
    case 'LOGIN':
      return {
        ...state,
        authentication: action.payload.user,
        token: action.payload.token,
      }
    case 'UPDATE':
      return { ...state, authentication: action.payload.user }
    case 'LOGOUT':
      return { ...state, authentication: EMPTY_USER, token: '' }
    default:
      return state
  }
}

export function AuthProvider({ children }) {
  const [state, dispatch] = useReducer(_authReducer, undefined, _initAuthState)

  const updateUser = (user) => {
    dispatch({ type: 'UPDATE', payload: { user } })
    clearCache('authentication')
    cache('authentication', user)
  }

  const login = (user, token, reuse = false) => {
    dispatch({ type: 'LOGIN', payload: { user, token } })
    if (!reuse && token && user) {
      cache('token', token)
      cache('authentication', user)
    }
  }

  const logout = () => {
    dispatch({ type: 'LOGOUT' })
    clearCache('token')
    clearCache('authentication')
  }

  const setTheme = (payload) => {
    dispatch({ type: 'THEME', payload })
    cache('theme', payload)
  }

  useEffect(() => {
    const savedTheme = getCache('theme') || state.theme
    const root = window.document.documentElement
    root.classList.remove('light', 'dark')

    if (savedTheme === 'system') {
      const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      root.classList.add(systemTheme)
    } else {
      root.classList.add(savedTheme)
    }
  }, [state.theme])

  return (
    <AuthContext.Provider value={{ state, setTheme, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  )
}
