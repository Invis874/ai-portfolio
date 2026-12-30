import React, { useState, useEffect, useRef } from 'react'
import { BrowserRouter, Routes, Route, Link, Navigate, useLocation } from 'react-router-dom'
import axios from 'axios'
import { ThemeProvider, useTheme } from './context/ThemeContext'
import ThemeToggle from './components/ThemeToggle'

import StoryBook from './components/storybook/StoryBook'
import FloatingMenu from './components/storybook/FloatingMenu'
import PublicChat from './components/PublicChat'
import OperatorChat from './components/OperatorChat'
import DataTable from './components/DataTable'
import Dashboard from './components/Dashboard'
import Login from './components/Login'
import Register from './components/Register'
import SuppliersList from './components/suppliers/SuppliersList'
import SupplierDetail from './components/suppliers/SupplierDetail'
import SupplierForm from './components/suppliers/SupplierForm'


let refreshPromise = null

async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise
  const refresh = localStorage.getItem('refresh_token')
  if (!refresh) throw new Error('no refresh token')
  refreshPromise = axios
    .post(`${import.meta.env.VITE_API_URL}/token/refresh/`, { refresh })
    .then(({ data }) => {
      localStorage.setItem('access_token', data.access)
      axios.defaults.headers.common['Authorization'] = `Bearer ${data.access}`
      return data.access
    })
    .finally(() => { refreshPromise = null })
  return refreshPromise
}

function AppContent() {
  const [token, setToken] = useState(localStorage.getItem('access_token'))
  const [user, setUser] = useState(null)
  const [role, setRole] = useState('guest')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const { darkMode } = useTheme()
  const location = useLocation()
  const navRef = useRef(null)
  const isHome = location.pathname === '/'

  // Закрываем меню при любом переходе
  useEffect(() => {
    setMobileMenuOpen(false)
  }, [location.pathname])

  useEffect(() => {
    const id = axios.interceptors.response.use(
      (r) => r,
      async (error) => {
        const original = error.config
        if (original?.url?.includes('/token/refresh/')) {
          return Promise.reject(error)
        }
        if (error.response?.status === 401 && !original._retry) {
          original._retry = true
          try {
            const newAccess = await refreshAccessToken()
            original.headers = { ...original.headers, Authorization: `Bearer ${newAccess}` }
            return axios(original)
          } catch (refreshError) {
            logout()
            return Promise.reject(refreshError)
          }
        }
        return Promise.reject(error)
      }
    )
    return () => axios.interceptors.response.eject(id)
  }, [])

  useEffect(() => {
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`
      fetchUser()
    } else {
      delete axios.defaults.headers.common['Authorization']
      setUser(null)
      setRole('guest')
    }
  }, [token])

  useEffect(() => {
    if (isHome) {
      document.documentElement.style.setProperty('--nav-height', '0px')
      return
    }
    const nav = navRef.current
    if (!nav) return
    const setHeight = () => {
      document.documentElement.style.setProperty('--nav-height', `${nav.offsetHeight}px`)
    }
    requestAnimationFrame(setHeight)
    const ro = new ResizeObserver(setHeight)
    ro.observe(nav)
    return () => ro.disconnect()
  }, [isHome])

  const fetchUser = async () => {
    try {
      const response = await axios.get(`${import.meta.env.VITE_API_URL}/users/me/`)
      setUser(response.data)
      const profileRes = await axios.get(`${import.meta.env.VITE_API_URL}/users/profile/`)
      setRole(profileRes.data.role)
    } catch (error) {
      console.error('Auth error:', error)
      logout()
    }
  }

  const logout = () => {
    localStorage.removeItem('access_token')
    localStorage.removeItem('refresh_token')
    setToken(null)
    setUser(null)
    setRole('guest')
  }

  const closeMenu = () => setMobileMenuOpen(false)

  const linkCls = darkMode
    ? 'hover:text-blue-400'
    : 'hover:text-blue-600'

  const mobileLinkCls = `py-3 block text-base ${darkMode ? 'text-gray-200' : 'text-gray-800'}`

  return (
    <div className={`min-h-screen theme-transition ${isHome ? 'table-bg' : ''} ${
      darkMode ? 'text-white' : 'text-gray-900'
    }`}>

      {!isHome && (
        <nav ref={navRef} className={`shadow-md p-4 sticky top-0 z-30 theme-transition ${
          darkMode ? 'bg-gray-800 border-b border-gray-700' : 'bg-white'
        }`}>
          <div className="container mx-auto flex justify-between items-center gap-2">
            <Link to="/" className={`text-xl font-bold theme-transition ${
              darkMode ? 'text-blue-400' : 'text-blue-600'
            }`}>
              🚀 AI Automation Portfolio
            </Link>

            {/* Десктопная навигация */}
            <div className="hidden md:flex items-center space-x-4 flex-wrap gap-2">
              <Link to="/" className={linkCls}>🏠 Главная</Link>
              <Link to="/chat" className={linkCls}>💬 Чат</Link>
              <Link to="/table" className={linkCls}>📊 Таблица</Link>
              <Link to="/dashboard" className={linkCls}>📈 Дашборд</Link>
              <Link to="/suppliers" className={linkCls}>📦 Поставщики</Link>
              {role === 'operator' && (
                <>
                  <Link to="/operator-chat" className={linkCls}>🎧 Чат оператора</Link>
                  <Link to="/suppliers/add" className={`${darkMode ? 'hover:text-green-400' : 'hover:text-green-600'}`}>
                    ➕ Добавить поставщика
                  </Link>
                </>
              )}
              <ThemeToggle />
              {user ? (
                <button onClick={logout} className={`${
                  darkMode ? 'text-red-400 hover:text-red-300' : 'text-red-600 hover:text-red-800'
                }`}>
                  Выйти ({user.username})
                </button>
              ) : (
                <>
                  <Link to="/login" className={`${
                    darkMode ? 'text-green-400 hover:text-green-300' : 'text-green-600 hover:text-green-800'
                  }`}>Вход</Link>
                  <Link to="/register" className={`${
                    darkMode ? 'text-blue-400 hover:text-blue-300' : 'text-blue-600 hover:text-blue-800'
                  }`}>Регистрация</Link>
                </>
              )}
            </div>

            {/* Мобильный гамбургер */}
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 -mr-2 text-2xl leading-none"
              aria-label="Меню"
            >☰</button>
          </div>
        </nav>
      )}

      {/* Мобильное меню (оверлей поверх контента) */}
      {!isHome && mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={closeMenu} />
          <div className={`absolute left-0 right-0 top-0 p-4 shadow-2xl max-h-screen overflow-y-auto ${
            darkMode ? 'bg-gray-800' : 'bg-white'
          }`}>
            <div className="flex justify-between items-center mb-4">
              <span className={`font-bold ${darkMode ? 'text-white' : 'text-gray-900'}`}>Меню</span>
              <button
                onClick={closeMenu}
                className={`text-2xl leading-none p-1 ${darkMode ? 'text-white' : 'text-gray-900'}`}
                aria-label="Закрыть"
              >×</button>
            </div>

            <div className={`flex flex-col divide-y ${darkMode ? 'divide-gray-700' : 'divide-gray-200'}`}>
              <Link to="/" onClick={closeMenu} className={mobileLinkCls}>🏠 Главная</Link>
              <Link to="/chat" onClick={closeMenu} className={mobileLinkCls}>💬 Чат</Link>
              <Link to="/table" onClick={closeMenu} className={mobileLinkCls}>📊 Таблица</Link>
              <Link to="/dashboard" onClick={closeMenu} className={mobileLinkCls}>📈 Дашборд</Link>
              <Link to="/suppliers" onClick={closeMenu} className={mobileLinkCls}>📦 Поставщики</Link>
              {role === 'operator' && (
                <>
                  <Link to="/operator-chat" onClick={closeMenu} className={mobileLinkCls}>🎧 Чат оператора</Link>
                  <Link to="/suppliers/add" onClick={closeMenu} className={mobileLinkCls}>➕ Добавить поставщика</Link>
                </>
              )}
              {user ? (
                <button
                  onClick={() => { logout(); closeMenu() }}
                  className="py-3 text-left text-base text-red-500"
                >
                  Выйти ({user.username})
                </button>
              ) : (
                <>
                  <Link to="/login" onClick={closeMenu} className={`py-3 block text-base text-green-500`}>Вход</Link>
                  <Link to="/register" onClick={closeMenu} className={`py-3 block text-base text-blue-500`}>Регистрация</Link>
                </>
              )}
              <div className="py-3">
                <ThemeToggle />
              </div>
            </div>
          </div>
        </div>
      )}

      {isHome && <FloatingMenu user={user} role={role} onLogout={logout} />}

      <main className={isHome ? '' : 'container mx-auto'}>
        <Routes>
          <Route path="/" element={<StoryBook />} />
          <Route path="/chat" element={<PublicChat user={user} />} />
          <Route path="/table" element={<DataTable userRole={role} token={token} />} />
          <Route path="/dashboard" element={<Dashboard token={token} />} />
          <Route path="/suppliers" element={<SuppliersList />} />
          <Route path="/suppliers/:id" element={<SupplierDetail />} />
          <Route path="/suppliers/add" element={
            role === 'operator' ? <SupplierForm /> : <Navigate to="/suppliers" />
          } />
          <Route path="/suppliers/edit/:id" element={
            role === 'operator' ? <SupplierForm /> : <Navigate to="/suppliers" />
          } />
          <Route path="/operator-chat" element={
            role === 'operator' ? <OperatorChat token={token} user={user} /> : <Navigate to="/" />
          } />
          <Route path="/login" element={<Login setToken={setToken} />} />
          <Route path="/register" element={<Register setToken={setToken} />} />
        </Routes>
      </main>
    </div>
  )
}

function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AppContent />
      </BrowserRouter>
    </ThemeProvider>
  )
}

export default App