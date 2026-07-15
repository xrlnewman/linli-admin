import request from '@/utils/request'

// ============ 鉴权 ============
export const authApi = {
  login: (d) => request.post('/admin/auth/login', d),
  me: () => request.get('/admin/auth/me'),
  logout: () => request.post('/admin/auth/logout'),
  changePassword: (d) => request.put('/admin/auth/password', d),
}

// ============ 角色权限 ============
export const roleApi = {
  list: () => request.get('/admin/roles'),
  permissions: () => request.get('/admin/roles/permissions'),
  create: (d) => request.post('/admin/roles', d),
  update: (id, d) => request.put(`/admin/roles/${id}`, d),
  remove: (id) => request.delete(`/admin/roles/${id}`),
}

// ============ 管理账号 ============
export const accountApi = {
  list: (params) => request.get('/admin/accounts', { params }),
  create: (d) => request.post('/admin/accounts', d),
  update: (id, d) => request.put(`/admin/accounts/${id}`, d),
  remove: (id) => request.delete(`/admin/accounts/${id}`),
  resetPassword: (id, password) =>
    request.put(`/admin/accounts/${id}/password`, { password }),
}

// ============ 卖家 ============
export const sellerApi = {
  list: (params) => request.get('/admin/sellers', { params }),
  create: (d) => request.post('/admin/sellers', d),
  update: (id, d) => request.put(`/admin/sellers/${id}`, d),
  remove: (id) => request.delete(`/admin/sellers/${id}`),
  audit: (id, d) => request.post(`/admin/sellers/${id}/audit`, d),
  toggleStatus: (id) => request.post(`/admin/sellers/${id}/toggle-status`),
}

// ============ 自提点 ============
export const pickupApi = {
  list: (params) => request.get('/admin/pickup-points', { params }),
  create: (d) => request.post('/admin/pickup-points', d),
  update: (id, d) => request.put(`/admin/pickup-points/${id}`, d),
  remove: (id) => request.delete(`/admin/pickup-points/${id}`),
  toggleStatus: (id) => request.post(`/admin/pickup-points/${id}/toggle-status`),
}

// ============ 商品分类 ============
export const categoryApi = {
  list: (params) => request.get('/admin/categories', { params }),
  create: (d) => request.post('/admin/categories', d),
  update: (id, d) => request.put(`/admin/categories/${id}`, d),
  remove: (id) => request.delete(`/admin/categories/${id}`),
}

// ============ 商品 ============
export const productApi = {
  list: (params) => request.get('/admin/products', { params }),
  show: (id) => request.get(`/admin/products/${id}`),
  create: (d) => request.post('/admin/products', d),
  update: (id, d) => request.put(`/admin/products/${id}`, d),
  remove: (id) => request.delete(`/admin/products/${id}`),
  toggleStatus: (id) => request.patch(`/admin/products/${id}/toggle-status`),
}

// ============ 团购 ============
export const groupBuyApi = {
  list: (params) => request.get('/admin/group-buys', { params }),
  show: (id) => request.get(`/admin/group-buys/${id}`),
  create: (d) => request.post('/admin/group-buys', d),
  update: (id, d) => request.put(`/admin/group-buys/${id}`, d),
  publish: (id) => request.post(`/admin/group-buys/${id}/publish`),
  close: (id) => request.post(`/admin/group-buys/${id}/close`),
  remove: (id) => request.delete(`/admin/group-buys/${id}`),
}

// ============ 订单 ============
export const orderApi = {
  list: (params) => request.get('/admin/orders', { params }),
  show: (id) => request.get(`/admin/orders/${id}`),
  stats: () => request.get('/admin/orders/stats'),
  ship: (id, data) => request.post(`/admin/orders/${id}/ship`, data),
  arrive: (id) => request.post(`/admin/orders/${id}/arrive`),
  arriveByGroupBuy: (d) => request.post('/admin/orders/arrive-by-group-buy', d),
  refund: (id, d) => request.post(`/admin/orders/${id}/refund`, d),
}

// ============ 跑腿 ============
export const errandApi = {
  list: (params) => request.get('/admin/errands', { params }),
  show: (id) => request.get(`/admin/errands/${id}`),
  stats: () => request.get('/admin/errands/stats'),
}

// ============ 搭子 ============
export const companionApi = {
  list: (params) => request.get('/admin/companions', { params }),
  show: (id) => request.get(`/admin/companions/${id}`),
  stats: () => request.get('/admin/companions/stats'),
  close: (id) => request.post(`/admin/companions/${id}/close`),
}

// ============ 系统设置 ============
export const settingApi = {
  // 拿分组 schema + 当前值：{ groups: [{ key, label, fields: [{ key, label, type, options?, value }] }] }
  get: () => request.get('/admin/settings'),
  // 保存：{ settings: { key: value, ... } }，仅提交本组字段
  update: (d) => request.put('/admin/settings', d),
}
