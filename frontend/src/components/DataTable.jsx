import React, { useState, useEffect } from 'react'
import axios from 'axios'
import { format, subDays, startOfMonth } from 'date-fns'
import { useTheme } from '../context/ThemeContext'
import DateRangeFilter from './common/DateRangeFilter'

const CATEGORY_LABELS = {
  pizza: '🍕 Пицца',
  rolls: '🍣 Роллы',
  salads: '🥗 Салаты',
  drinks: '🥤 Напитки',
}

const STATUS_LABELS = {
  pending: '⏳ Ожидает',
  confirmed: '✅ Подтверждён',
  cancelled: '❌ Отменён',
}

const STATUS_COLORS = {
  pending: 'bg-yellow-100 text-yellow-800',
  confirmed: 'bg-green-100 text-green-800',
  cancelled: 'bg-red-100 text-red-800',
}

function DataTable({ userRole, token }) {
  const { darkMode } = useTheme()
  const isStaff = userRole === 'operator' || userRole === 'admin'

  const [orders, setOrders] = useState([])
  const [filteredOrders, setFilteredOrders] = useState([])
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)

  const [expandedOrderId, setExpandedOrderId] = useState(null)
  const [expandedPendingId, setExpandedPendingId] = useState(null)

  const [formItems, setFormItems] = useState([{ product_name: '', quantity: 1 }])
  const [sessionKey, setSessionKey] = useState('')
  const [editingOrder, setEditingOrder] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  // Фильтры
  const [selectedStatus, setSelectedStatus] = useState('all')
  const [dateRange, setDateRange] = useState([
    {
      startDate: subDays(new Date(), 30),
      endDate: new Date(),
      key: 'selection',
    },
  ])

  useEffect(() => {
    fetchOrders()
    fetchProducts()
  }, [])

  useEffect(() => {
    applyFilters()
  }, [orders, dateRange, selectedStatus])

  const fetchOrders = async () => {
    setLoading(true)
    try {
      const r = await axios.get(`${import.meta.env.VITE_API_URL}/orders/`)
      setOrders(r.data)
    } catch (e) {
      console.error('fetchOrders:', e)
    } finally {
      setLoading(false)
    }
  }

  const fetchProducts = async () => {
    try {
      const r = await axios.get(`${import.meta.env.VITE_API_URL}/products/`)
      setProducts((r.data || []).filter(p => p.is_active))
    } catch (e) {
      console.error('fetchProducts:', e)
    }
  }

  const applyFilters = () => {
    let filtered = [...orders]

    if (selectedStatus !== 'all') {
      filtered = filtered.filter(o => o.status === selectedStatus)
    }

    const start = format(dateRange[0].startDate, 'yyyy-MM-dd')
    const end = format(dateRange[0].endDate, 'yyyy-MM-dd')
    filtered = filtered.filter(o => {
      const d = format(new Date(o.created_at), 'yyyy-MM-dd')
      return d >= start && d <= end
    })

    setFilteredOrders(filtered)
  }

  const clearFilters = () => {
    setDateRange([
      {
        startDate: subDays(new Date(), 30),
        endDate: new Date(),
        key: 'selection',
      },
    ])
    setSelectedStatus('all')
  }

  const setLast7Days = () => {
    setDateRange([
      { startDate: subDays(new Date(), 7), endDate: new Date(), key: 'selection' },
    ])
  }

  const setLast30Days = () => {
    setDateRange([
      { startDate: subDays(new Date(), 30), endDate: new Date(), key: 'selection' },
    ])
  }

  const setThisMonth = () => {
    setDateRange([
      { startDate: startOfMonth(new Date()), endDate: new Date(), key: 'selection' },
    ])
  }

  const resetForm = () => {
    setFormItems([{ product_name: '', quantity: 1 }])
    setSessionKey('')
    setEditingOrder(null)
    setError(null)
  }

  const addItem = () => setFormItems([...formItems, { product_name: '', quantity: 1 }])
  const removeItem = (i) => setFormItems(formItems.filter((_, idx) => idx !== i))
  const updateItem = (i, field, value) => {
    const next = [...formItems]
    next[i] = { ...next[i], [field]: value }
    setFormItems(next)
  }

  const formTotal = formItems.reduce((acc, it) => {
    const p = products.find(p => p.name === it.product_name)
    return acc + (p ? Number(p.price) * (it.quantity || 0) : 0)
  }, 0)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)
    const filtered = formItems.filter(i => i.product_name && i.quantity > 0)
    if (filtered.length === 0) {
      setError('Добавьте хотя бы одну позицию')
      return
    }
    setSubmitting(true)
    try {
      const payload = { session_key: sessionKey || undefined, items: filtered }
      if (editingOrder) {
        await axios.put(`${import.meta.env.VITE_API_URL}/orders/${editingOrder.id}/`, payload)
      } else {
        await axios.post(`${import.meta.env.VITE_API_URL}/sales/create_with_items/`, payload)
      }
      await fetchOrders()
      resetForm()
    } catch (err) {
      setError(err.response?.data?.error || 'Ошибка при сохранении')
    } finally {
      setSubmitting(false)
    }
  }

  const handleEdit = (order) => {
    setEditingOrder(order)
    setFormItems(order.items.map(i => ({
      product_name: i.product_name,
      quantity: i.quantity,
    })))
    setSessionKey(order.session_key || '')
    setError(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleDelete = async (id) => {
    if (!window.confirm(`Удалить заказ #${id}?`)) return
    try {
      await axios.delete(`${import.meta.env.VITE_API_URL}/orders/${id}/`)
      await fetchOrders()
    } catch (e) {
      alert(e.response?.data?.error || 'Ошибка удаления')
    }
  }

  const handleConfirm = async (id) => {
    try {
      await axios.post(`${import.meta.env.VITE_API_URL}/orders/${id}/confirm/`)
      await fetchOrders()
    } catch (e) {
      alert(e.response?.data?.error || 'Ошибка подтверждения')
    }
  }

  const handleCancel = async (id) => {
    if (!window.confirm('Отменить заказ?')) return
    try {
      await axios.post(`${import.meta.env.VITE_API_URL}/orders/${id}/cancel/`)
      await fetchOrders()
    } catch (e) {
      alert(e.response?.data?.error || 'Ошибка отмены')
    }
  }

  const pendingOrders = orders.filter(o => o.status === 'pending')

  const totals = filteredOrders.reduce((acc, o) => {
    acc.count += 1
    acc.revenue += Number(o.total_price)
    acc.items += o.items.length
    return acc
  }, { count: 0, revenue: 0, items: 0 })

  const inputCls = `px-3 py-2 border rounded transition-colors ${
    darkMode ? 'bg-gray-600 border-gray-500 text-white' : 'bg-white border-gray-300 text-gray-900'
  }`

  return (
    <div className={`rounded-lg shadow-md p-6 m-4 ${darkMode ? 'bg-gray-800' : 'bg-white'}`}>
      <div className="flex justify-between items-center mb-6">
        <h2 className={`text-2xl font-bold ${darkMode ? 'text-white' : 'text-gray-900'}`}>📋 Заказы</h2>
        {isStaff && (
          <span className={`px-3 py-1 rounded-full text-sm ${
            darkMode ? 'bg-green-900 text-green-200' : 'bg-green-100 text-green-800'
          }`}>
            Режим оператора
          </span>
        )}
      </div>

      {/* Панель фильтров */}
      <div className={`p-4 rounded-lg mb-6 ${darkMode ? 'bg-gray-700' : 'bg-gray-50'}`}>
        <h3 className={`font-bold mb-3 ${darkMode ? 'text-white' : 'text-gray-900'}`}>🔍 Фильтры</h3>
        <div className="grid md:grid-cols-3 gap-4 items-start">
          <div>
            <label className={`block text-sm mb-1 ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>Период</label>
            <DateRangeFilter dateRange={dateRange} setDateRange={setDateRange} />
          </div>

          <div>
            <label className={`block text-sm mb-1 ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>Статус</label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className={`w-full px-3 py-2 border rounded focus:outline-none focus:border-blue-500 transition-colors ${
                darkMode ? 'bg-gray-600 border-gray-500 text-white' : 'bg-white border-gray-300 text-gray-900'
              }`}
            >
              <option value="all">📋 Все статусы</option>
              <option value="pending">⏳ Ожидает</option>
              <option value="confirmed">✅ Подтверждён</option>
              <option value="cancelled">❌ Отменён</option>
            </select>
          </div>

          <div className="flex items-center justify-end pt-6">
            <button
              onClick={clearFilters}
              className={`px-4 py-2 rounded transition-colors whitespace-nowrap ${
                darkMode ? 'bg-gray-600 text-white hover:bg-gray-500' : 'bg-gray-500 text-white hover:bg-gray-600'
              }`}
            >
              Сбросить фильтры
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 mt-3">
          <button
            onClick={setLast7Days}
            className={`px-3 py-1 rounded text-sm transition-colors ${
              darkMode ? 'bg-gray-600 text-white hover:bg-gray-500' : 'bg-gray-300 text-gray-800 hover:bg-gray-400'
            }`}
          >7 дней</button>
          <button
            onClick={setLast30Days}
            className={`px-3 py-1 rounded text-sm transition-colors ${
              darkMode ? 'bg-gray-600 text-white hover:bg-gray-500' : 'bg-gray-300 text-gray-800 hover:bg-gray-400'
            }`}
          >30 дней</button>
          <button
            onClick={setThisMonth}
            className={`px-3 py-1 rounded text-sm transition-colors ${
              darkMode ? 'bg-gray-600 text-white hover:bg-gray-500' : 'bg-gray-300 text-gray-800 hover:bg-gray-400'
            }`}
          >Этот месяц</button>
        </div>

        <div className={`mt-3 text-sm ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
          Показано: {filteredOrders.length} из {orders.length} заказов
          {totals.revenue > 0 && (
            <span className="ml-4">
              | Позиций: {totals.items} | Итого: {totals.revenue.toLocaleString()} ₽
            </span>
          )}
        </div>
      </div>

      {/* Мини-блок: заказы от бота, ожидающие подтверждения (не фильтруется) */}
      {isStaff && pendingOrders.length > 0 && (
        <div className={`p-4 rounded-lg mb-6 border-2 border-yellow-400 ${darkMode ? 'bg-gray-700' : 'bg-yellow-50'}`}>
          <h3 className={`font-bold mb-3 ${darkMode ? 'text-yellow-300' : 'text-yellow-800'}`}>
            🔔 Ожидают подтверждения ({pendingOrders.length})
          </h3>
          <div className="space-y-2">
            {pendingOrders.map(o => {
              const isOpen = expandedPendingId === o.id
              return (
                <div key={o.id} className={`rounded border ${darkMode ? 'border-gray-600 bg-gray-800' : 'border-gray-300 bg-white'}`}>
                  <div className="flex items-center justify-between p-3 gap-2 flex-wrap">
                    <button
                      onClick={() => setExpandedPendingId(isOpen ? null : o.id)}
                      className={`flex-1 text-left flex items-center gap-3 ${darkMode ? 'text-white' : 'text-gray-900'}`}
                    >
                      <span className="text-lg">{isOpen ? '▾' : '▸'}</span>
                      <span className="font-mono">#{o.id}</span>
                      <span className="text-sm">
                        {o.items.length} поз. · {Number(o.total_price).toLocaleString()} ₽
                      </span>
                      <span className="text-xs opacity-70">
                        {new Date(o.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      {o.session_key && <span className="text-xs opacity-70">гость</span>}
                    </button>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleConfirm(o.id)}
                        className="bg-green-600 text-white px-3 py-1 rounded text-sm hover:bg-green-700"
                      >✅ Подтвердить</button>
                      <button
                        onClick={() => handleCancel(o.id)}
                        className="bg-red-600 text-white px-3 py-1 rounded text-sm hover:bg-red-700"
                      >❌</button>
                    </div>
                  </div>
                  {isOpen && (
                    <div className={`px-3 pb-3 pt-2 border-t ${darkMode ? 'border-gray-600' : 'border-gray-200'}`}>
                      <table className="w-full text-sm">
                        <thead>
                          <tr className={darkMode ? 'text-gray-400' : 'text-gray-600'}>
                            <th className="text-left p-1">Продукт</th>
                            <th className="text-right p-1">Кол-во</th>
                            <th className="text-right p-1">Выручка</th>
                          </tr>
                        </thead>
                        <tbody>
                          {o.items.map(i => (
                            <tr key={i.id} className={darkMode ? 'text-gray-200' : 'text-gray-800'}>
                              <td className="p-1">{i.product_name}</td>
                              <td className="p-1 text-right">{i.quantity}</td>
                              <td className="p-1 text-right">{Number(i.revenue).toLocaleString()} ₽</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Форма создания/редактирования заказа */}
      {isStaff && (
        <div className={`p-4 rounded-lg mb-6 ${darkMode ? 'bg-gray-700' : 'bg-gray-50'}`}>
          <h3 className={`font-bold mb-3 ${darkMode ? 'text-white' : 'text-gray-900'}`}>
            {editingOrder ? `✏️ Редактирование заказа #${editingOrder.id}` : '➕ Новый заказ'}
          </h3>

          <form onSubmit={handleSubmit}>
            <div className="mb-4">
              <label className={`block text-sm mb-1 ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                Session key (для гостя, опционально)
              </label>
              <input
                type="text"
                value={sessionKey}
                onChange={e => setSessionKey(e.target.value)}
                placeholder="необязательно"
                className={`w-full md:w-1/2 ${inputCls}`}
              />
            </div>

            <h4 className={`text-sm font-bold mb-2 ${darkMode ? 'text-gray-200' : 'text-gray-700'}`}>Позиции</h4>

            {formItems.map((item, i) => (
              <div key={i} className="flex gap-2 mb-2">
                <select
                  value={item.product_name}
                  onChange={e => updateItem(i, 'product_name', e.target.value)}
                  className={`flex-1 ${inputCls}`}
                >
                  <option value="">— выберите продукт —</option>
                  {products.map(p => (
                    <option key={p.id} value={p.name}>{p.name} — {p.price}₽</option>
                  ))}
                </select>
                <input
                  type="number"
                  min="1"
                  value={item.quantity}
                  onChange={e => updateItem(i, 'quantity', parseInt(e.target.value) || 1)}
                  className={`w-24 ${inputCls}`}
                />
                <button
                  type="button"
                  onClick={() => removeItem(i)}
                  disabled={formItems.length === 1}
                  className="px-3 text-red-600 hover:text-red-800 disabled:opacity-30"
                >✕</button>
              </div>
            ))}

            <button type="button" onClick={addItem} className="text-sm text-blue-600 hover:text-blue-800 mb-4">
              + Добавить позицию
            </button>

            <div className={`text-lg font-bold mb-4 ${darkMode ? 'text-white' : 'text-gray-900'}`}>
              Итого: {formTotal.toLocaleString()} ₽
            </div>

            {error && (
              <div className={`p-3 rounded mb-4 ${darkMode ? 'bg-red-900 text-red-200' : 'bg-red-100 text-red-800'}`}>
                {error}
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={submitting}
                className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-50"
              >
                {submitting ? 'Сохранение...' : (editingOrder ? 'Сохранить' : 'Создать заказ')}
              </button>
              {editingOrder && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="bg-gray-400 text-white px-4 py-2 rounded hover:bg-gray-500"
                >Отмена</button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Таблица заказов с разворачивающимися строками */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className={darkMode ? 'bg-gray-700' : 'bg-gray-100'}>
              <th className={`p-3 w-10 ${darkMode ? 'text-white' : 'text-gray-900'}`}></th>
              <th className={`p-3 text-left ${darkMode ? 'text-white' : 'text-gray-900'}`}>№</th>
              <th className={`p-3 text-right ${darkMode ? 'text-white' : 'text-gray-900'}`}>Позиций</th>
              <th className={`p-3 text-right ${darkMode ? 'text-white' : 'text-gray-900'}`}>Сумма</th>
              <th className={`p-3 text-left ${darkMode ? 'text-white' : 'text-gray-900'}`}>Дата</th>
              <th className={`p-3 text-left ${darkMode ? 'text-white' : 'text-gray-900'}`}>Статус</th>
              {isStaff && <th className={`p-3 ${darkMode ? 'text-white' : 'text-gray-900'}`}>Действия</th>}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={isStaff ? 7 : 6} className="p-3 text-center">Загрузка...</td></tr>
            ) : filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={isStaff ? 7 : 6} className={`p-3 text-center ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                  Нет заказов за выбранный период
                </td>
              </tr>
            ) : (
              filteredOrders.map(o => {
                const isExpanded = expandedOrderId === o.id
                return (
                  <React.Fragment key={o.id}>
                    <tr className={`border-t ${darkMode ? 'border-gray-700 hover:bg-gray-700' : 'border-gray-200 hover:bg-gray-50'}`}>
                      <td className="p-3 text-center">
                        <button
                          onClick={() => setExpandedOrderId(isExpanded ? null : o.id)}
                          className={`font-bold text-lg ${darkMode ? 'text-blue-400' : 'text-blue-600'}`}
                          title={isExpanded ? 'Свернуть' : 'Развернуть'}
                        >
                          {isExpanded ? '−' : '+'}
                        </button>
                      </td>
                      <td className={`p-3 font-mono ${darkMode ? 'text-gray-200' : 'text-gray-800'}`}>#{o.id}</td>
                      <td className={`p-3 text-right ${darkMode ? 'text-gray-200' : 'text-gray-800'}`}>{o.items.length}</td>
                      <td className={`p-3 text-right font-bold ${darkMode ? 'text-gray-200' : 'text-gray-800'}`}>
                        {Number(o.total_price).toLocaleString()} ₽
                      </td>
                      <td className={`p-3 ${darkMode ? 'text-gray-200' : 'text-gray-800'}`}>
                        <div>{new Date(o.created_at).toLocaleString('ru-RU')}</div>
                        {o.created_by_username && (
                          <div className={`text-xs ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                            создал: {o.created_by_username}
                          </div>
                        )}
                      </td>
                      <td className="p-3">
                        <span className={`px-2 py-1 rounded text-xs ${STATUS_COLORS[o.status] || ''}`}>
                          {STATUS_LABELS[o.status] || o.status}
                        </span>
                      </td>
                      {isStaff && (
                        <td className="p-3 whitespace-nowrap">
                          <button
                            onClick={() => handleEdit(o)}
                            className={`mr-2 ${darkMode ? 'text-blue-400 hover:text-blue-300' : 'text-blue-600 hover:text-blue-800'}`}
                            title="Редактировать"
                          >✏️</button>
                          <button
                            onClick={() => handleDelete(o.id)}
                            className={`${darkMode ? 'text-red-400 hover:text-red-300' : 'text-red-600 hover:text-red-800'}`}
                            title="Удалить"
                          >🗑️</button>
                        </td>
                      )}
                    </tr>
                    {isExpanded && (
                      <tr>
                        <td colSpan={isStaff ? 7 : 6} className="p-0">
                          <div className={`p-4 ${darkMode ? 'bg-gray-900' : 'bg-gray-100'}`}>
                            <table className="w-full text-sm">
                              <thead>
                                <tr className={darkMode ? 'text-gray-400' : 'text-gray-600'}>
                                  <th className="text-left p-2">Продукт</th>
                                  <th className="text-left p-2">Категория</th>
                                  <th className="text-right p-2">Количество</th>
                                  <th className="text-right p-2">Выручка</th>
                                </tr>
                              </thead>
                              <tbody>
                                {o.items.map(i => (
                                  <tr key={i.id} className={`border-t ${darkMode ? 'border-gray-700' : 'border-gray-200'}`}>
                                    <td className={`p-2 ${darkMode ? 'text-gray-200' : 'text-gray-800'}`}>{i.product_name}</td>
                                    <td className={`p-2 ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>
                                      {CATEGORY_LABELS[i.category] || i.category}
                                    </td>
                                    <td className={`p-2 text-right ${darkMode ? 'text-gray-200' : 'text-gray-800'}`}>{i.quantity}</td>
                                    <td className={`p-2 text-right ${darkMode ? 'text-gray-200' : 'text-gray-800'}`}>
                                      {Number(i.revenue).toLocaleString()} ₽
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default DataTable