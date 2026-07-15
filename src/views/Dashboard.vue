<script setup>
import { onMounted, ref } from 'vue'
import { orderApi } from '@/api'
import StatCard from '@/components/StatCard.vue'

const loading = ref(false)
const stats = ref({})

// 统计卡片配置：从 stats 中按多种可能的字段名取值，做容错
function pick(obj, keys, fallback = 0) {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k]
  }
  return fallback
}

const cards = ref([])

function buildCards(s) {
  cards.value = [
    {
      label: '今日成交额',
      value: '¥' + pick(s, ['today_amount', 'todayAmount', 'today_sales'], 0),
      icon: 'Money',
      theme: 'success',
      sub: '今日已支付订单金额',
    },
    {
      label: '待发货',
      value: pick(s, ['pending_ship', 'pendingShip', 'paid', 'to_ship'], 0),
      icon: 'Box',
      theme: 'warning',
      sub: '已支付待发货',
    },
    {
      label: '配送中',
      value: pick(s, ['shipping', 'in_transit', 'shipped'], 0),
      icon: 'Van',
      theme: 'primary',
      sub: '已发货待收货',
    },
    {
      label: '已完成',
      value: pick(s, ['completed', 'arrived', 'done', 'finished'], 0),
      icon: 'CircleCheck',
      theme: 'info',
      sub: '累计已完成订单',
    },
  ]
}

async function load() {
  loading.value = true
  try {
    const data = await orderApi.stats()
    stats.value = data || {}
    buildCards(stats.value)
  } catch {
    // 接口未就绪时给出占位卡片，保证页面可用
    buildCards({})
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div v-loading="loading" class="dashboard">
    <div class="dashboard__welcome">
      <h2>工作台</h2>
      <p>欢迎回来，这里汇总了平台核心运营指标。</p>
    </div>

    <el-row :gutter="20">
      <el-col
        v-for="(c, i) in cards"
        :key="i"
        :xs="24"
        :sm="12"
        :lg="6"
        class="dashboard__col"
      >
        <StatCard
          :label="c.label"
          :value="c.value"
          :icon="c.icon"
          :theme="c.theme"
          :sub="c.sub"
        />
      </el-col>
    </el-row>

    <el-card class="dashboard__panel" shadow="never">
      <template #header>
        <div class="dashboard__panel-header">
          <span>平台概览</span>
        </div>
      </template>
      <el-empty
        description="更多运营图表与数据看板将在后续版本接入"
        :image-size="120"
      />
    </el-card>
  </div>
</template>

<style scoped>
.dashboard__welcome {
  margin-bottom: 20px;
}
.dashboard__welcome h2 {
  margin: 0 0 6px;
  font-size: 20px;
  color: #1f2d3d;
}
.dashboard__welcome p {
  margin: 0;
  font-size: 13px;
  color: #909399;
}
.dashboard__col {
  margin-bottom: 20px;
}
.dashboard__panel {
  margin-top: 4px;
  border-radius: 12px;
}
.dashboard__panel-header {
  font-weight: 600;
  color: #1f2d3d;
}
</style>
