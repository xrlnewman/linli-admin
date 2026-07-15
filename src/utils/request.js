import axios from 'axios'
import { ElMessage } from 'element-plus'

// 统一 axios 实例：所有请求自动带 /api 前缀
const request = axios.create({
  baseURL: '/api',
  timeout: 15000,
})

// 请求拦截器：自动注入 JWT token
request.interceptors.request.use(
  (config) => {
    // 延迟引入，避免与 pinia store 形成模块循环依赖
    const token = localStorage.getItem('linli_admin_token')
    if (token) {
      config.headers = config.headers || {}
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error),
)

// 响应拦截器：拆统一信封 + 全局错误处理
request.interceptors.response.use(
  (res) => {
    const body = res.data
    // 若返回的是统一信封 { code, message, data }
    if (body && typeof body === 'object' && 'code' in body) {
      if (body.code === 0) {
        return body.data
      }
      // 业务失败：弹错误并 reject
      ElMessage.error(body.message || '请求失败')
      return Promise.reject(new Error(body.message || '请求失败'))
    }
    // 非信封格式（如文件流等）直接返回原始 data
    return body
  },
  async (error) => {
    const { response } = error || {}

    if (response) {
      const status = response.status
      const data = response.data || {}

      if (status === 401) {
        // 未登录 / token 失效：清会话并跳登录
        const { useUserStore } = await import('@/stores/user')
        const { default: router } = await import('@/router')
        try {
          useUserStore().logout()
        } catch {
          // store 尚未初始化时忽略
        }
        ElMessage.error(data.message || '登录已过期，请重新登录')
        if (router.currentRoute.value.path !== '/login') {
          router.push('/login')
        }
        return Promise.reject(error)
      }

      if (status === 422) {
        // 表单校验失败：取第一条错误信息
        let msg = data.message || '提交的数据有误'
        if (data.errors && typeof data.errors === 'object') {
          const first = Object.values(data.errors)[0]
          if (Array.isArray(first) && first.length) msg = first[0]
          else if (typeof first === 'string') msg = first
        }
        ElMessage.error(msg)
        return Promise.reject(error)
      }

      // 其它 HTTP 错误
      ElMessage.error(data.message || `请求出错（${status}）`)
      return Promise.reject(error)
    }

    // 无响应（网络错误 / 超时）
    ElMessage.error(error?.message || '网络异常，请稍后重试')
    return Promise.reject(error)
  },
)

export default request
