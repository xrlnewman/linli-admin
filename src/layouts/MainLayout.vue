<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import * as ElIcons from '@element-plus/icons-vue'
import { ElMessageBox, ElMessage } from 'element-plus'
import { useUserStore } from '@/stores/user'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

// 侧边栏折叠状态
const collapsed = ref(false)

// 由路由表生成菜单项：取根布局下的 children，过滤 meta.title 且非 hidden
const menus = computed(() => {
  const root = router.getRoutes().find((r) => r.path === '/' && r.children?.length)
  const children = root?.children || []
  return children
    .filter((r) => r.meta?.title && !r.meta?.hidden)
    .map((r) => ({
      // 拼成绝对路径供 el-menu router 模式跳转
      path: r.path.startsWith('/') ? r.path : `/${r.path}`,
      title: r.meta.title,
      icon: r.meta.icon,
    }))
})

// 字符串图标名 → 组件
function resolveIcon(name) {
  return ElIcons[name] || ElIcons.Menu
}

// 当前激活菜单
const activeMenu = computed(() => route.path)

// 面包屑：固定「邻里管理后台」+ 当前页标题
const breadcrumbTitle = computed(() => route.meta?.title || '')

// 当前用户显示名
const displayName = computed(
  () => userStore.info?.name || userStore.info?.username || '管理员',
)
const avatarText = computed(() => displayName.value.slice(0, 1).toUpperCase())

// 退出登录
async function handleLogout() {
  try {
    await ElMessageBox.confirm('确定要退出登录吗？', '提示', {
      confirmButtonText: '退出',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return // 用户取消
  }
  userStore.logout()
  ElMessage.success('已退出登录')
  router.push('/login')
}

// 下拉菜单命令分发
function onCommand(cmd) {
  if (cmd === 'logout') handleLogout()
}
</script>

<template>
  <el-container class="layout">
    <!-- 侧边栏 -->
    <el-aside :width="collapsed ? '64px' : '220px'" class="layout__aside">
      <div class="layout__logo">
        <el-icon class="layout__logo-icon"><HomeFilled /></el-icon>
        <span v-show="!collapsed" class="layout__logo-text">邻里管理后台</span>
      </div>
      <el-scrollbar>
        <el-menu
          :default-active="activeMenu"
          :collapse="collapsed"
          :collapse-transition="false"
          router
          background-color="#1f2a40"
          text-color="#c3cbd6"
          active-text-color="#ffffff"
        >
          <el-menu-item v-for="m in menus" :key="m.path" :index="m.path">
            <el-icon><component :is="resolveIcon(m.icon)" /></el-icon>
            <template #title>{{ m.title }}</template>
          </el-menu-item>
        </el-menu>
      </el-scrollbar>
    </el-aside>

    <el-container>
      <!-- 顶栏 -->
      <el-header class="layout__header">
        <div class="layout__header-left">
          <el-icon class="layout__collapse" @click="collapsed = !collapsed">
            <Fold v-if="!collapsed" />
            <Expand v-else />
          </el-icon>
          <el-breadcrumb separator="/">
            <el-breadcrumb-item>邻里管理后台</el-breadcrumb-item>
            <el-breadcrumb-item>{{ breadcrumbTitle }}</el-breadcrumb-item>
          </el-breadcrumb>
        </div>
        <div class="layout__header-right">
          <el-dropdown trigger="click" @command="onCommand">
            <div class="layout__user">
              <el-avatar :size="32" class="layout__avatar">{{ avatarText }}</el-avatar>
              <span class="layout__username">{{ displayName }}</span>
              <el-icon><ArrowDown /></el-icon>
            </div>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="logout">
                  <el-icon><SwitchButton /></el-icon>
                  退出登录
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </el-header>

      <!-- 主内容 -->
      <el-main class="layout__main">
        <router-view v-slot="{ Component }">
          <transition name="fade-slide" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </el-main>
    </el-container>
  </el-container>
</template>

<style scoped>
.layout {
  height: 100vh;
}

/* 侧边栏 */
.layout__aside {
  background: #1f2a40;
  transition: width 0.25s ease;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.layout__logo {
  height: 60px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 18px;
  color: #fff;
  font-weight: 700;
  font-size: 16px;
  white-space: nowrap;
  background: rgba(255, 255, 255, 0.03);
}
.layout__logo-icon {
  font-size: 22px;
  color: #4f8cff;
}
.layout__logo-text {
  letter-spacing: 1px;
}
.layout__aside :deep(.el-menu) {
  border-right: none;
}

/* 顶栏 */
.layout__header {
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #fff;
  border-bottom: 1px solid #eef0f4;
  box-shadow: 0 1px 4px rgba(31, 45, 61, 0.04);
}
.layout__header-left {
  display: flex;
  align-items: center;
  gap: 16px;
}
.layout__collapse {
  font-size: 20px;
  cursor: pointer;
  color: #5a6677;
  transition: color 0.2s;
}
.layout__collapse:hover {
  color: #3366ff;
}
.layout__user {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 8px;
  transition: background 0.2s;
}
.layout__user:hover {
  background: #f4f6fa;
}
.layout__avatar {
  background: linear-gradient(135deg, #4f8cff, #3366ff);
  color: #fff;
  font-weight: 600;
}
.layout__username {
  font-size: 14px;
  color: #1f2d3d;
}

/* 主内容 */
.layout__main {
  background: #f4f6fa;
  padding: 20px;
}

/* 路由切换动画 */
.fade-slide-enter-active,
.fade-slide-leave-active {
  transition: all 0.2s ease;
}
.fade-slide-enter-from {
  opacity: 0;
  transform: translateY(8px);
}
.fade-slide-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}
</style>
