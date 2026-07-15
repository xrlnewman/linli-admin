import { createRouter, createWebHashHistory } from 'vue-router'

// 路由表：children 的 meta.icon 使用 @element-plus/icons-vue 的组件「名字符串」，
// 由布局侧边栏统一解析渲染，避免在路由层引入组件造成的额外耦合。
const routes = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/Login.vue'),
    meta: { title: '登录', hidden: true },
  },
  {
    path: '/',
    component: () => import('@/layouts/MainLayout.vue'),
    redirect: '/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'Dashboard',
        component: () => import('@/views/Dashboard.vue'),
        meta: { title: '工作台', icon: 'Odometer' },
      },
      {
        path: 'sellers',
        name: 'Sellers',
        component: () => import('@/views/Sellers.vue'),
        meta: { title: '卖家', icon: 'Shop' },
      },
      {
        path: 'products',
        name: 'Products',
        component: () => import('@/views/Products.vue'),
        meta: { title: '商品', icon: 'Goods' },
      },
      {
        path: 'group-buys',
        name: 'GroupBuys',
        component: () => import('@/views/GroupBuys.vue'),
        meta: { title: '团购', icon: 'Sell' },
      },
      {
        path: 'orders',
        name: 'Orders',
        component: () => import('@/views/Orders.vue'),
        meta: { title: '订单', icon: 'List' },
      },
      {
        path: 'pickup-points',
        name: 'PickupPoints',
        component: () => import('@/views/PickupPoints.vue'),
        meta: { title: '自提点', icon: 'LocationFilled' },
      },
      {
        path: 'categories',
        name: 'Categories',
        component: () => import('@/views/Categories.vue'),
        meta: { title: '分类', icon: 'Menu' },
      },
      {
        path: 'errands',
        name: 'Errands',
        component: () => import('@/views/Errands.vue'),
        meta: { title: '跑腿', icon: 'Bicycle' },
      },
      {
        path: 'companions',
        name: 'Companions',
        component: () => import('@/views/Companions.vue'),
        meta: { title: '搭子', icon: 'UserFilled' },
      },
      {
        path: 'roles',
        name: 'Roles',
        component: () => import('@/views/Roles.vue'),
        meta: { title: '角色权限', icon: 'Lock' },
      },
      {
        path: 'accounts',
        name: 'Accounts',
        component: () => import('@/views/Accounts.vue'),
        meta: { title: '账号', icon: 'Avatar' },
      },
      {
        path: 'settings',
        name: 'Settings',
        component: () => import('@/views/Settings.vue'),
        meta: { title: '系统设置', icon: 'Setting' },
      },
    ],
  },
  // 兜底：未匹配路由回首页
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

const router = createRouter({
  history: createWebHashHistory(),
  routes,
})

// 全局前置守卫：未登录访问受保护页 → 跳登录
router.beforeEach((to, _from, next) => {
  const hasToken = !!localStorage.getItem('linli_admin_token')
  if (to.path !== '/login' && !hasToken) {
    next('/login')
  } else if (to.path === '/login' && hasToken) {
    // 已登录又访问登录页 → 直接进工作台
    next('/dashboard')
  } else {
    next()
  }
})

export default router
