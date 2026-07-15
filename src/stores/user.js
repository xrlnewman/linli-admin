import { defineStore } from 'pinia'
import request from '@/utils/request'

// localStorage 存储键
const TOKEN_KEY = 'linli_admin_token'
const INFO_KEY = 'linli_admin_info'
const PERMS_KEY = 'linli_admin_perms'
const ROLES_KEY = 'linli_admin_roles'

// 安全解析本地 JSON，失败回退默认值
function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

export const useUserStore = defineStore('user', {
  state: () => ({
    token: localStorage.getItem(TOKEN_KEY) || '',
    info: readJSON(INFO_KEY, null), // {id,username,name,avatar}
    permissions: readJSON(PERMS_KEY, []), // 权限名数组
    roles: readJSON(ROLES_KEY, []), // 角色数组
  }),

  getters: {
    // 是否已登录
    isLogged: (state) => !!state.token,
    // 角色名集合（兼容 role 为字符串或 {name} 对象两种形态）
    roleNames: (state) =>
      (state.roles || []).map((r) => (typeof r === 'string' ? r : r?.name)).filter(Boolean),
    // 权限判断：super 角色直接放行，否则看权限列表是否包含
    hasPerm: (state) => (name) => {
      if (!name) return true
      const roleNames = (state.roles || []).map((r) =>
        typeof r === 'string' ? r : r?.name,
      )
      if (roleNames.includes('super')) return true
      return (state.permissions || []).includes(name)
    },
  },

  actions: {
    // 写入会话信息并持久化到 localStorage
    setSession({ token, admin, roles, permissions }) {
      if (token !== undefined) {
        this.token = token || ''
        if (token) localStorage.setItem(TOKEN_KEY, token)
        else localStorage.removeItem(TOKEN_KEY)
      }
      if (admin !== undefined) {
        this.info = admin || null
        if (admin) localStorage.setItem(INFO_KEY, JSON.stringify(admin))
        else localStorage.removeItem(INFO_KEY)
      }
      if (roles !== undefined) {
        this.roles = roles || []
        localStorage.setItem(ROLES_KEY, JSON.stringify(this.roles))
      }
      if (permissions !== undefined) {
        this.permissions = permissions || []
        localStorage.setItem(PERMS_KEY, JSON.stringify(this.permissions))
      }
    },

    // 登录：调后端鉴权接口，成功后写入会话
    async login(username, password) {
      const data = await request.post('/admin/auth/login', { username, password })
      // request 已拆出信封 data 层 → { token, admin, roles, permissions }
      this.setSession({
        token: data.token,
        admin: data.admin,
        roles: data.roles || [],
        permissions: data.permissions || [],
      })
      return data
    },

    // 退出：清空内存与本地存储
    logout() {
      this.token = ''
      this.info = null
      this.permissions = []
      this.roles = []
      localStorage.removeItem(TOKEN_KEY)
      localStorage.removeItem(INFO_KEY)
      localStorage.removeItem(PERMS_KEY)
      localStorage.removeItem(ROLES_KEY)
    },
  },
})
