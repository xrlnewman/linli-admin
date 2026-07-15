<script setup>
import { computed } from 'vue'
import * as ElIcons from '@element-plus/icons-vue'

/**
 * 通用统计卡片
 * - label: 指标名称
 * - value: 指标数值（大字展示）
 * - icon : @element-plus/icons-vue 组件名（字符串）
 * - theme: 主题色 primary | success | warning | danger | info
 * - sub  : 底部辅助说明
 */
const props = defineProps({
  label: { type: String, default: '' },
  value: { type: [Number, String], default: 0 },
  icon: { type: String, default: 'DataLine' },
  theme: { type: String, default: 'primary' },
  sub: { type: String, default: '' },
})

// 解析图标组件，找不到时回退到 DataLine
const iconComp = computed(() => ElIcons[props.icon] || ElIcons.DataLine)

// 各主题对应的渐变配色
const themeMap = {
  primary: { from: '#4f8cff', to: '#3366ff' },
  success: { from: '#36d1a0', to: '#1bbf86' },
  warning: { from: '#ffb648', to: '#ff9a2e' },
  danger: { from: '#ff6b7a', to: '#f5455c' },
  info: { from: '#9aa5b1', to: '#7b8794' },
}
const colors = computed(() => themeMap[props.theme] || themeMap.primary)
const iconBg = computed(
  () => `linear-gradient(135deg, ${colors.value.from}, ${colors.value.to})`,
)
</script>

<template>
  <div class="stat-card">
    <div class="stat-card__icon" :style="{ background: iconBg }">
      <el-icon :size="24"><component :is="iconComp" /></el-icon>
    </div>
    <div class="stat-card__body">
      <div class="stat-card__label">{{ label }}</div>
      <div class="stat-card__value">{{ value }}</div>
      <div v-if="sub" class="stat-card__sub">{{ sub }}</div>
    </div>
  </div>
</template>

<style scoped>
.stat-card {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 20px;
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 2px 12px rgba(31, 45, 61, 0.06);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}
.stat-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(31, 45, 61, 0.1);
}
.stat-card__icon {
  flex: 0 0 56px;
  width: 56px;
  height: 56px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  box-shadow: 0 6px 14px rgba(51, 102, 255, 0.18);
}
.stat-card__body {
  flex: 1;
  min-width: 0;
}
.stat-card__label {
  font-size: 13px;
  color: #909399;
  margin-bottom: 6px;
}
.stat-card__value {
  font-size: 28px;
  font-weight: 700;
  line-height: 1.1;
  color: #1f2d3d;
}
.stat-card__sub {
  margin-top: 6px;
  font-size: 12px;
  color: #c0c4cc;
}
</style>
