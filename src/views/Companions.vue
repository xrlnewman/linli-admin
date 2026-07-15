<script setup>
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import dayjs from 'dayjs'
import { companionApi } from '@/api'
import StatCard from '@/components/StatCard.vue'

// ============ 常量映射 ============
// type: sport/meal/kid/shop/carpool/errand
const TYPE_META = {
  sport: { label: '运动', type: 'success' },
  meal: { label: '拼饭', type: 'warning' },
  kid: { label: '带娃', type: 'primary' },
  shop: { label: '逛街', type: 'danger' },
  carpool: { label: '拼车', type: 'info' },
  errand: { label: '跑腿', type: 'warning' },
}
// status: open/full/closed/finished/cancelled
const STATUS_META = {
  open: { label: '报名中', type: 'success' },
  full: { label: '已满员', type: 'warning' },
  closed: { label: '已下架', type: 'danger' },
  finished: { label: '已结束', type: 'info' },
  cancelled: { label: '已取消', type: 'info' },
}
const STATUS_TABS = [
  { value: '', label: '全部' },
  { value: 'open', label: '报名中' },
  { value: 'full', label: '已满员' },
  { value: 'closed', label: '已下架' },
  { value: 'finished', label: '已结束' },
  { value: 'cancelled', label: '已取消' },
]
// cost_type: free/aa/paid
const COST_META = {
  free: { label: '免费', type: 'success' },
  aa: { label: 'AA制', type: 'warning' },
  paid: { label: '付费', type: 'danger' },
}

function typeLabel(t) {
  return TYPE_META[t]?.label || t || '-'
}
function typeTag(t) {
  return TYPE_META[t]?.type || 'info'
}
function statusLabel(s) {
  return STATUS_META[s]?.label || s || '-'
}
function statusTag(s) {
  return STATUS_META[s]?.type || 'info'
}
function costLabel(c) {
  return COST_META[c]?.label || c || '-'
}
function costTag(c) {
  return COST_META[c]?.type || 'info'
}

function money(v) {
  if (v === null || v === undefined || v === '') return '0.00'
  return Number(v).toFixed(2)
}
function fmt(t) {
  return t ? dayjs(t).format('YYYY-MM-DD HH:mm') : '-'
}
// 费用展示：免费/AA 不显示金额，付费显示金额
function costDisplay(row) {
  if (row.cost_type === 'paid') return `付费 ¥${money(row.fee)}`
  return costLabel(row.cost_type)
}
// 是否可下架（与后端 close 守卫一致：cancelled/finished 终态不可）
function canClose(row) {
  return !['cancelled', 'finished', 'closed'].includes(row.status)
}

// ============ 顶部统计 ============
const statsLoading = ref(false)
const cards = ref([])

function buildCards(s) {
  const by = s.by_status || {}
  cards.value = [
    {
      label: '报名中活动',
      value: by.open ?? 0,
      icon: 'Promotion',
      theme: 'success',
      sub: '当前开放报名',
    },
    {
      label: '已满员',
      value: by.full ?? 0,
      icon: 'UserFilled',
      theme: 'warning',
      sub: '名额已满',
    },
    {
      label: '已下架',
      value: by.closed ?? 0,
      icon: 'CircleClose',
      theme: 'danger',
      sub: '违规下架活动',
    },
    {
      label: '今日新增',
      value: s.today_created ?? 0,
      icon: 'Calendar',
      theme: 'primary',
      sub: '今日发起活动',
    },
    {
      label: '报名人次',
      value: s.joined_total ?? 0,
      icon: 'User',
      theme: 'primary',
      sub: '当前有效报名',
    },
    {
      label: '活动总数',
      value: s.total ?? 0,
      icon: 'List',
      theme: 'info',
      sub: '累计全部活动',
    },
  ]
}

async function loadStats() {
  statsLoading.value = true
  try {
    const data = await companionApi.stats()
    buildCards(data || {})
  } catch {
    buildCards({})
  } finally {
    statsLoading.value = false
  }
}

// ============ 列表 + 筛选 + 分页 ============
const listLoading = ref(false)
const rows = ref([])
const total = ref(0)
const filters = reactive({
  status: '',
  type: '',
  keyword: '',
})
const page = ref(1)
const pageSize = ref(15)

function buildParams() {
  const p = { page: page.value, per_page: pageSize.value }
  if (filters.status) p.status = filters.status
  if (filters.type) p.type = filters.type
  if (filters.keyword.trim()) p.keyword = filters.keyword.trim()
  return p
}

async function loadList() {
  listLoading.value = true
  try {
    const data = await companionApi.list(buildParams())
    rows.value = data?.list || []
    total.value = data?.total || 0
  } catch {
    rows.value = []
    total.value = 0
  } finally {
    listLoading.value = false
  }
}

function onStatusTab(val) {
  filters.status = val
  page.value = 1
  loadList()
}
function onSearch() {
  page.value = 1
  loadList()
}
function onReset() {
  filters.status = ''
  filters.type = ''
  filters.keyword = ''
  page.value = 1
  loadList()
}
function onPageChange(p) {
  page.value = p
  loadList()
}
function onSizeChange(s) {
  pageSize.value = s
  page.value = 1
  loadList()
}

// ============ 违规下架 ============
const opLoadingId = ref(null)
async function doClose(row) {
  try {
    await ElMessageBox.confirm(
      `确认将活动「${row.title}」违规下架？下架后用户不可再报名，报名/留言记录保留备查。`,
      '违规下架确认',
      { type: 'warning', confirmButtonText: '确认下架', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  opLoadingId.value = row.id
  try {
    await companionApi.close(row.id)
    ElMessage.success('已下架')
    await Promise.all([loadList(), loadStats()])
    if (drawerVisible.value && detail.value?.id === row.id) await openDetail(row)
  } catch {
    // 失败已由 request 弹窗
  } finally {
    opLoadingId.value = null
  }
}

// ============ 详情抽屉 ============
const drawerVisible = ref(false)
const detailLoading = ref(false)
const detail = ref(null)

async function openDetail(row) {
  drawerVisible.value = true
  detailLoading.value = true
  detail.value = null
  try {
    const data = await companionApi.show(row.id)
    detail.value = data
  } catch {
    detail.value = null
  } finally {
    detailLoading.value = false
  }
}

// 详情地点文案
function locText(loc) {
  if (!loc) return '—'
  const parts = [loc.name, loc.address].filter(Boolean)
  return parts.length ? parts.join(' · ') : '—'
}

onMounted(() => {
  loadStats()
  loadList()
})
</script>

<template>
  <div class="companions-page">
    <!-- 统计卡片 -->
    <el-row v-loading="statsLoading" :gutter="16" class="stat-row">
      <el-col
        v-for="(c, i) in cards"
        :key="i"
        :xs="12"
        :sm="8"
        :md="8"
        :lg="4"
        class="stat-col"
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

    <!-- 筛选区 -->
    <el-card shadow="never" class="filter-card">
      <el-tabs :model-value="filters.status" @tab-change="onStatusTab">
        <el-tab-pane
          v-for="t in STATUS_TABS"
          :key="t.value"
          :label="t.label"
          :name="t.value"
        />
      </el-tabs>

      <el-form :inline="true" class="filter-form" @submit.prevent>
        <el-form-item label="类型">
          <el-select
            v-model="filters.type"
            placeholder="全部"
            clearable
            style="width: 130px"
          >
            <el-option label="运动" value="sport" />
            <el-option label="拼饭" value="meal" />
            <el-option label="带娃" value="kid" />
            <el-option label="逛街" value="shop" />
            <el-option label="拼车" value="carpool" />
            <el-option label="跑腿" value="errand" />
          </el-select>
        </el-form-item>
        <el-form-item label="关键词">
          <el-input
            v-model="filters.keyword"
            placeholder="活动标题"
            clearable
            style="width: 220px"
            @keyup.enter="onSearch"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="onSearch">查询</el-button>
          <el-button @click="onReset">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 列表 -->
    <el-card shadow="never" class="table-card">
      <el-table
        v-loading="listLoading"
        :data="rows"
        stripe
        row-key="id"
        empty-text="暂无搭子活动数据"
      >
        <el-table-column label="类型" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="typeTag(row.type)" effect="light">
              {{ typeLabel(row.type) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="标题" min-width="180">
          <template #default="{ row }">
            <el-link type="primary" :underline="false" @click="openDetail(row)">
              <span class="ellipsis">{{ row.title || '—' }}</span>
            </el-link>
          </template>
        </el-table-column>
        <el-table-column label="发起人" min-width="130">
          <template #default="{ row }">
            <div class="cell-user">
              <span>{{ row.user_nickname || '匿名用户' }}</span>
              <span v-if="row.user_phone" class="muted">{{
                row.user_phone
              }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="地点" min-width="130">
          <template #default="{ row }">
            <span>{{ row.location_name || '—' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="已报名" width="120" align="center">
          <template #default="{ row }">
            <span class="join-text">
              {{ row.joined_count ?? 0 }} / {{ row.max_people ?? '-' }}
            </span>
            <el-progress
              v-if="row.max_people"
              :percentage="
                Math.min(
                  100,
                  Math.round(((row.joined_count || 0) / row.max_people) * 100),
                )
              "
              :show-text="false"
              :stroke-width="4"
            />
          </template>
        </el-table-column>
        <el-table-column label="费用方式" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="costTag(row.cost_type)" effect="plain" size="small">
              {{ costDisplay(row) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="statusTag(row.status)" effect="dark">
              {{ statusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="活动时间" width="150">
          <template #default="{ row }">
            <span class="muted">{{ fmt(row.start_at) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right" align="center">
          <template #default="{ row }">
            <el-button size="small" text type="primary" @click="openDetail(row)">
              详情
            </el-button>
            <el-button
              size="small"
              type="danger"
              :disabled="!canClose(row) || opLoadingId === row.id"
              @click="doClose(row)"
            >
              下架
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pager">
        <el-pagination
          background
          layout="total, sizes, prev, pager, next, jumper"
          :total="total"
          :current-page="page"
          :page-size="pageSize"
          :page-sizes="[15, 30, 50, 100]"
          @current-change="onPageChange"
          @size-change="onSizeChange"
        />
      </div>
    </el-card>

    <!-- 详情抽屉 -->
    <el-drawer
      v-model="drawerVisible"
      title="搭子活动详情"
      size="540px"
      :destroy-on-close="true"
    >
      <div v-loading="detailLoading">
        <template v-if="detail">
          <div class="detail-head">
            <div>
              <el-tag :type="typeTag(detail.type)" effect="light" size="small">
                {{ typeLabel(detail.type) }}
              </el-tag>
              <span class="detail-head__title">{{ detail.title || '—' }}</span>
            </div>
            <el-tag :type="statusTag(detail.status)" effect="dark" size="large">
              {{ statusLabel(detail.status) }}
            </el-tag>
          </div>

          <div v-if="detail.description" class="detail-text">
            {{ detail.description }}
          </div>

          <el-descriptions :column="2" border size="small" class="detail-desc">
            <el-descriptions-item label="发起人">
              {{ detail.user?.nickname || '匿名' }}
            </el-descriptions-item>
            <el-descriptions-item label="联系电话">
              {{ detail.user?.phone || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="费用方式">
              <el-tag
                :type="costTag(detail.cost_type)"
                effect="plain"
                size="small"
              >
                {{ costLabel(detail.cost_type) }}
              </el-tag>
              <span v-if="detail.cost_type === 'paid'" class="amount">
                ¥{{ money(detail.fee) }}</span
              >
            </el-descriptions-item>
            <el-descriptions-item label="报名情况">
              <span class="join-text"
                >{{ detail.joined_count ?? 0 }} /
                {{ detail.max_people ?? '-' }}</span
              >
            </el-descriptions-item>
            <el-descriptions-item label="活动时间">
              {{ fmt(detail.start_at) }}
            </el-descriptions-item>
            <el-descriptions-item label="报名截止">
              {{ detail.deadline ? fmt(detail.deadline) : '不限' }}
            </el-descriptions-item>
            <el-descriptions-item label="活动地点" :span="2">
              {{ locText(detail.location) }}
            </el-descriptions-item>
          </el-descriptions>

          <!-- 报名成员 -->
          <div class="section-title">
            报名成员
            <span class="muted small"
              >（{{ (detail.participants || []).length }} 人）</span
            >
          </div>
          <template v-if="(detail.participants || []).length">
            <div class="member-list">
              <div
                v-for="p in detail.participants"
                :key="p.id"
                class="member-item"
              >
                <el-avatar :size="32" :src="p.user?.avatar">
                  {{ (p.user?.nickname || '?').slice(0, 1) }}
                </el-avatar>
                <div class="member-info">
                  <div>{{ p.user?.nickname || '匿名' }}</div>
                  <div class="muted small">
                    报名于 {{ fmt(p.joined_at) }}
                  </div>
                </div>
                <span v-if="p.user?.phone" class="muted small">{{
                  p.user.phone
                }}</span>
              </div>
            </div>
          </template>
          <el-empty v-else description="暂无报名" :image-size="60" />

          <!-- 留言 -->
          <div class="section-title">
            活动留言
            <span class="muted small"
              >（{{ (detail.comments || []).length }} 条）</span
            >
          </div>
          <template v-if="(detail.comments || []).length">
            <div
              v-for="c in detail.comments"
              :key="c.id"
              class="comment-item"
            >
              <el-avatar :size="28" :src="c.user?.avatar">
                {{ (c.user?.nickname || '?').slice(0, 1) }}
              </el-avatar>
              <div class="comment-body">
                <div class="comment-head">
                  <span class="comment-name">{{
                    c.user?.nickname || '匿名'
                  }}</span>
                  <span class="muted small">{{ fmt(c.created_at) }}</span>
                </div>
                <div class="comment-content">{{ c.content }}</div>
              </div>
            </div>
          </template>
          <el-empty v-else description="暂无留言" :image-size="60" />

          <!-- 下架按钮 -->
          <div class="drawer-actions">
            <el-button
              type="danger"
              :disabled="!canClose(detail) || opLoadingId === detail.id"
              @click="doClose(detail)"
            >
              违规下架
            </el-button>
          </div>
        </template>
        <el-empty v-else-if="!detailLoading" description="未获取到活动详情" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.companions-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.stat-row {
  row-gap: 16px;
}
.filter-card,
.table-card {
  border-radius: 12px;
}
.filter-form {
  margin-top: 4px;
}
.pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
.cell-user {
  display: flex;
  flex-direction: column;
  line-height: 1.4;
}
.muted {
  color: #909399;
  font-size: 12px;
}
.small {
  font-size: 12px;
}
.amount {
  color: #f5455c;
  font-weight: 600;
  margin-left: 4px;
}
.join-text {
  font-weight: 600;
  color: #1f2d3d;
}
.ellipsis {
  display: inline-block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: bottom;
}
/* 详情 */
.detail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
.detail-head__title {
  margin-left: 8px;
  font-size: 16px;
  font-weight: 700;
  color: #1f2d3d;
}
.detail-text {
  background: #f7f9fc;
  border-radius: 8px;
  padding: 10px 12px;
  font-size: 13px;
  color: #606266;
  margin-bottom: 12px;
}
.detail-desc {
  margin-bottom: 8px;
}
.section-title {
  margin: 18px 0 10px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2d3d;
  padding-left: 8px;
  border-left: 3px solid #3366ff;
}
.member-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.member-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
}
.member-info {
  flex: 1;
  min-width: 0;
  line-height: 1.3;
}
.comment-item {
  display: flex;
  gap: 10px;
  padding: 8px 0;
  border-bottom: 1px solid #f0f2f5;
}
.comment-body {
  flex: 1;
  min-width: 0;
}
.comment-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 2px;
}
.comment-name {
  font-size: 13px;
  font-weight: 600;
  color: #303133;
}
.comment-content {
  font-size: 13px;
  color: #606266;
}
.drawer-actions {
  display: flex;
  gap: 12px;
  margin-top: 24px;
  padding-top: 16px;
  border-top: 1px solid #ebeef5;
}
</style>
