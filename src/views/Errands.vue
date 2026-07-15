<script setup>
import { onMounted, reactive, ref } from 'vue'
import dayjs from 'dayjs'
import { errandApi } from '@/api'
import StatCard from '@/components/StatCard.vue'

// ============ 常量映射 ============
// type: buy 帮买 / send 帮送 / task 帮办
const TYPE_META = {
  buy: { label: '帮买', type: 'warning' },
  send: { label: '帮送', type: 'primary' },
  task: { label: '帮办', type: 'success' },
}
// status: pending/accepted/in_progress/completed/cancelled
const STATUS_META = {
  pending: { label: '待接单', type: 'info' },
  accepted: { label: '已接单', type: 'warning' },
  in_progress: { label: '进行中', type: 'primary' },
  completed: { label: '已完成', type: 'success' },
  cancelled: { label: '已取消', type: 'danger' },
}
const STATUS_TABS = [
  { value: '', label: '全部' },
  { value: 'pending', label: '待接单' },
  { value: 'accepted', label: '已接单' },
  { value: 'in_progress', label: '进行中' },
  { value: 'completed', label: '已完成' },
  { value: 'cancelled', label: '已取消' },
]
// pay_status: paid / unpaid
const PAY_META = {
  paid: { label: '已支付', type: 'success' },
  unpaid: { label: '未支付', type: 'info' },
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
function payLabel(s) {
  return PAY_META[s]?.label || s || '-'
}
function payTag(s) {
  return PAY_META[s]?.type || 'info'
}

function money(v) {
  if (v === null || v === undefined || v === '') return '0.00'
  return Number(v).toFixed(2)
}
function fmt(t) {
  return t ? dayjs(t).format('YYYY-MM-DD HH:mm:ss') : '-'
}
// fee + tip 合计（费用列展示）
function totalFee(row) {
  return money(Number(row.fee || 0) + Number(row.tip || 0))
}
// 地址对象 {name,address} → 文案（后端可能为 null）
function addrText(addr) {
  if (!addr) return '—'
  const parts = [addr.name, addr.address].filter(Boolean)
  return parts.length ? parts.join(' · ') : '—'
}

// ============ 顶部统计 ============
const statsLoading = ref(false)
const cards = ref([])

function buildCards(s) {
  const by = s.by_status || {}
  const pay = s.by_pay_status || {}
  cards.value = [
    {
      label: '今日发单',
      value: s.today_orders ?? 0,
      icon: 'Bicycle',
      theme: 'primary',
      sub: `今日完成 ${s.today_completed ?? 0} 单`,
    },
    {
      label: '待接单',
      value: by.pending ?? 0,
      icon: 'Clock',
      theme: 'info',
      sub: '等待跑腿员接单',
    },
    {
      label: '进行中',
      value: (by.accepted ?? 0) + (by.in_progress ?? 0),
      icon: 'Loading',
      theme: 'warning',
      sub: '已接单 + 配送中',
    },
    {
      label: '已完成',
      value: by.completed ?? 0,
      icon: 'CircleCheck',
      theme: 'success',
      sub: '累计已完成',
    },
    {
      label: '已支付',
      value: pay.paid ?? 0,
      icon: 'Wallet',
      theme: 'success',
      sub: `未支付 ${pay.unpaid ?? 0} 单`,
    },
    {
      label: '订单总数',
      value: s.total ?? 0,
      icon: 'List',
      theme: 'primary',
      sub: '累计全部跑腿单',
    },
  ]
}

async function loadStats() {
  statsLoading.value = true
  try {
    const data = await errandApi.stats()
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
  dateRange: [],
})
const page = ref(1)
const pageSize = ref(15)

function buildParams() {
  const p = { page: page.value, per_page: pageSize.value }
  if (filters.status) p.status = filters.status
  if (filters.type) p.type = filters.type
  if (filters.keyword.trim()) p.keyword = filters.keyword.trim()
  if (filters.dateRange && filters.dateRange.length === 2) {
    p.start_date = filters.dateRange[0]
    p.end_date = filters.dateRange[1]
  }
  return p
}

async function loadList() {
  listLoading.value = true
  try {
    const data = await errandApi.list(buildParams())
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
  filters.dateRange = []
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

// ============ 详情抽屉（只读） ============
const drawerVisible = ref(false)
const detailLoading = ref(false)
const detail = ref(null)

async function openDetail(row) {
  drawerVisible.value = true
  detailLoading.value = true
  detail.value = null
  try {
    const data = await errandApi.show(row.id)
    detail.value = data
  } catch {
    detail.value = null
  } finally {
    detailLoading.value = false
  }
}

// 详情时间线
function timelineItems(d) {
  if (!d) return []
  const tl = d.timeline || {}
  const items = [
    { key: 'created', label: '发单', at: tl.created_at },
    { key: 'accepted', label: '接单', at: tl.accepted_at },
    { key: 'completed', label: '完成', at: tl.completed_at },
  ]
  if (tl.cancelled_at) {
    items.push({ key: 'cancelled', label: '取消', at: tl.cancelled_at, danger: true })
  }
  return items
}

onMounted(() => {
  loadStats()
  loadList()
})
</script>

<template>
  <div class="errands-page">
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
            <el-option label="帮买" value="buy" />
            <el-option label="帮送" value="send" />
            <el-option label="帮办" value="task" />
          </el-select>
        </el-form-item>
        <el-form-item label="关键词">
          <el-input
            v-model="filters.keyword"
            placeholder="单号 / 标题 / 联系电话"
            clearable
            style="width: 220px"
            @keyup.enter="onSearch"
          />
        </el-form-item>
        <el-form-item label="发单时间">
          <el-date-picker
            v-model="filters.dateRange"
            type="daterange"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            value-format="YYYY-MM-DD"
            style="width: 240px"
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
        empty-text="暂无跑腿订单数据"
      >
        <el-table-column label="单号" min-width="160">
          <template #default="{ row }">
            <el-link type="primary" :underline="false" @click="openDetail(row)">
              {{ row.order_no }}
            </el-link>
          </template>
        </el-table-column>
        <el-table-column label="类型" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="typeTag(row.type)" effect="light">
              {{ typeLabel(row.type) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="标题" min-width="180">
          <template #default="{ row }">
            <span class="ellipsis">{{ row.title || '—' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="发单人" min-width="130">
          <template #default="{ row }">
            <div class="cell-user">
              <span>{{ row.user_nickname || '匿名用户' }}</span>
              <span v-if="row.user_phone" class="muted">{{
                row.user_phone
              }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="跑腿员" min-width="130">
          <template #default="{ row }">
            <div v-if="row.runner_id" class="cell-user">
              <span>{{ row.runner_nickname || '—' }}</span>
              <span v-if="row.runner_phone" class="muted">{{
                row.runner_phone
              }}</span>
            </div>
            <span v-else class="muted">未接单</span>
          </template>
        </el-table-column>
        <el-table-column label="费用(含小费)" min-width="120" align="right">
          <template #default="{ row }">
            <span class="amount">¥{{ totalFee(row) }}</span>
            <div v-if="Number(row.tip) > 0" class="muted small">
              含小费 ¥{{ money(row.tip) }}
            </div>
          </template>
        </el-table-column>
        <el-table-column label="支付" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="payTag(row.pay_status)" effect="plain" size="small">
              {{ payLabel(row.pay_status) }}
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
        <el-table-column label="发单时间" width="170">
          <template #default="{ row }">
            <span class="muted">{{ fmt(row.created_at) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="90" fixed="right" align="center">
          <template #default="{ row }">
            <el-button size="small" text type="primary" @click="openDetail(row)">
              查看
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

    <!-- 详情抽屉（只读） -->
    <el-drawer
      v-model="drawerVisible"
      title="跑腿订单详情"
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
          <div class="detail-no muted">单号：{{ detail.order_no }}</div>

          <div v-if="detail.detail" class="detail-text">
            {{ detail.detail }}
          </div>

          <!-- 地址 / 联系人 -->
          <div class="section-title">取送信息</div>
          <el-descriptions :column="1" border size="small">
            <el-descriptions-item label="起点地址">
              {{ addrText(detail.from_address) }}
            </el-descriptions-item>
            <el-descriptions-item label="终点地址">
              {{ addrText(detail.to_address) }}
            </el-descriptions-item>
            <el-descriptions-item label="联系人">
              {{ detail.contact_name || '—' }}
              <span v-if="detail.contact_phone" class="muted">
                （{{ detail.contact_phone }}）</span
              >
            </el-descriptions-item>
            <el-descriptions-item label="期望时间">
              {{ detail.expect_time ? fmt(detail.expect_time) : '—' }}
            </el-descriptions-item>
            <el-descriptions-item v-if="detail.remark" label="备注">
              {{ detail.remark }}
            </el-descriptions-item>
          </el-descriptions>

          <!-- 双方 -->
          <div class="section-title">发单人 / 跑腿员</div>
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="发单人">
              {{ detail.user?.nickname || '匿名' }}
            </el-descriptions-item>
            <el-descriptions-item label="电话">
              {{ detail.user?.phone || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="跑腿员">
              {{ detail.runner?.nickname || '未接单' }}
            </el-descriptions-item>
            <el-descriptions-item label="电话">
              {{ detail.runner?.phone || '—' }}
            </el-descriptions-item>
          </el-descriptions>

          <!-- 费用 -->
          <div class="section-title">费用明细</div>
          <div class="amount-box">
            <div v-if="detail.amount?.budget" class="amount-row">
              <span>预算</span><span>¥{{ money(detail.amount.budget) }}</span>
            </div>
            <div class="amount-row">
              <span>跑腿费</span><span>¥{{ money(detail.amount?.fee) }}</span>
            </div>
            <div class="amount-row">
              <span>小费</span><span>¥{{ money(detail.amount?.tip) }}</span>
            </div>
            <div class="amount-row">
              <span>距离</span><span>{{ money(detail.amount?.distance) }} km</span>
            </div>
            <el-divider class="amount-divider" />
            <div class="amount-row amount-row--total">
              <span>实付金额</span>
              <span class="amount">¥{{ money(detail.amount?.pay_amount) }}</span>
            </div>
            <div class="amount-row">
              <span>支付状态</span>
              <el-tag
                :type="payTag(detail.pay_status)"
                effect="plain"
                size="small"
              >
                {{ payLabel(detail.pay_status) }}
              </el-tag>
            </div>
          </div>

          <!-- 时间线 -->
          <div class="section-title">流转时间线</div>
          <el-timeline class="detail-timeline">
            <el-timeline-item
              v-for="item in timelineItems(detail)"
              :key="item.key"
              :type="item.danger ? 'danger' : item.at ? 'success' : 'info'"
              :hollow="!item.at"
              :timestamp="item.at ? fmt(item.at) : '未发生'"
            >
              {{ item.label }}
            </el-timeline-item>
          </el-timeline>

          <!-- 互评 -->
          <div class="section-title">双方互评</div>
          <template v-if="(detail.reviews || []).length">
            <div
              v-for="rv in detail.reviews"
              :key="rv.id"
              class="review-item"
            >
              <div class="review-head">
                <el-tag size="small" effect="plain">
                  {{ rv.role === 'publisher' ? '发单人评价' : '跑腿员评价' }}
                </el-tag>
                <el-rate
                  :model-value="rv.rating"
                  disabled
                  size="small"
                />
              </div>
              <div class="review-content">{{ rv.content || '（无文字评价）' }}</div>
              <div class="muted small">{{ fmt(rv.created_at) }}</div>
            </div>
          </template>
          <el-empty
            v-else
            description="暂无评价"
            :image-size="60"
          />
        </template>
        <el-empty v-else-if="!detailLoading" description="未获取到订单详情" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.errands-page {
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
  margin-bottom: 4px;
}
.detail-head__title {
  margin-left: 8px;
  font-size: 16px;
  font-weight: 700;
  color: #1f2d3d;
}
.detail-no {
  margin-bottom: 12px;
}
.detail-text {
  background: #f7f9fc;
  border-radius: 8px;
  padding: 10px 12px;
  font-size: 13px;
  color: #606266;
  margin-bottom: 4px;
}
.section-title {
  margin: 18px 0 10px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2d3d;
  padding-left: 8px;
  border-left: 3px solid #3366ff;
}
.amount-box {
  background: #f7f9fc;
  border-radius: 8px;
  padding: 12px 16px;
}
.amount-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
  color: #606266;
  padding: 4px 0;
}
.amount-row--total {
  font-size: 15px;
  font-weight: 600;
  color: #1f2d3d;
}
.amount-divider {
  margin: 8px 0;
}
.detail-timeline {
  padding-left: 4px;
}
.review-item {
  padding: 10px 0;
  border-bottom: 1px solid #f0f2f5;
}
.review-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 6px;
}
.review-content {
  font-size: 13px;
  color: #303133;
  margin-bottom: 4px;
}
</style>
