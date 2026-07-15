<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import dayjs from 'dayjs'
import { orderApi, pickupApi } from '@/api'
import StatCard from '@/components/StatCard.vue'

// ============ 常量：状态 / 履约方式映射 ============
// status: pending_pay/paid/delivering/arrived/picked/completed/cancelled/refunded
const STATUS_META = {
  pending_pay: { label: '待付款', type: 'info' },
  paid: { label: '已付款', type: 'warning' },
  delivering: { label: '配送中', type: 'primary' },
  arrived: { label: '已到货', type: 'success' },
  picked: { label: '已自提', type: 'success' },
  completed: { label: '已完成', type: 'success' },
  cancelled: { label: '已取消', type: 'info' },
  refunded: { label: '已退款', type: 'danger' },
}
// 状态 tab：全部 + 各状态
const STATUS_TABS = [
  { value: '', label: '全部' },
  { value: 'pending_pay', label: '待付款' },
  { value: 'paid', label: '已付款' },
  { value: 'delivering', label: '配送中' },
  { value: 'arrived', label: '已到货' },
  { value: 'picked', label: '已自提' },
  { value: 'completed', label: '已完成' },
  { value: 'cancelled', label: '已取消' },
  { value: 'refunded', label: '已退款' },
]
const FULFILL_META = {
  pickup: { label: '自提', type: 'success' },
  delivery: { label: '配送', type: 'warning' },
}

function statusLabel(s) {
  return STATUS_META[s]?.label || s || '-'
}
function statusType(s) {
  return STATUS_META[s]?.type || 'info'
}
function fulfillLabel(f) {
  return FULFILL_META[f]?.label || f || '-'
}
function fulfillType(f) {
  return FULFILL_META[f]?.type || 'info'
}
// 快递公司代码 → 中文名（命中常用快递映射，否则原样回显，便于 allow-create 自定义公司）
function expressLabel(code) {
  if (!code) return ''
  return EXPRESS_OPTIONS.find((o) => o.value === code)?.label || code
}

// 金额格式化：后端返回字符串 "86.10"
function money(v) {
  if (v === null || v === undefined || v === '') return '0.00'
  return Number(v).toFixed(2)
}
// 时间格式化（dayjs），空值返回占位
function fmt(t) {
  return t ? dayjs(t).format('YYYY-MM-DD HH:mm:ss') : '-'
}

// ============ 顶部统计 ============
const statsLoading = ref(false)
const cards = ref([])

function buildCards(s) {
  const by = s.by_status || {}
  cards.value = [
    {
      label: '今日成交额',
      value: '¥' + money(s.today_paid_amount),
      icon: 'Money',
      theme: 'success',
      sub: `今日下单 ${s.today_orders ?? 0} 笔`,
    },
    {
      label: '待付款',
      value: by.pending_pay ?? 0,
      icon: 'Wallet',
      theme: 'info',
      sub: '等待买家付款',
    },
    {
      label: '已付款 / 待处理',
      value: by.paid ?? 0,
      icon: 'Box',
      theme: 'warning',
      sub: '待发货 / 待到货',
    },
    {
      label: '配送中',
      value: by.delivering ?? 0,
      icon: 'Van',
      theme: 'primary',
      sub: '配送单运输中',
    },
    {
      label: '已到货',
      value: by.arrived ?? 0,
      icon: 'LocationFilled',
      theme: 'success',
      sub: '到点待自提 / 已送达',
    },
    {
      label: '已自提 / 完成',
      value: (by.picked ?? 0) + (by.completed ?? 0),
      icon: 'CircleCheck',
      theme: 'success',
      sub: '已核销 + 已完成',
    },
    {
      label: '已退款',
      value: by.refunded ?? 0,
      icon: 'RefreshLeft',
      theme: 'danger',
      sub: '已退款订单',
    },
    {
      label: '订单总数',
      value: s.total ?? 0,
      icon: 'List',
      theme: 'primary',
      sub: '累计全部订单',
    },
  ]
}

async function loadStats() {
  statsLoading.value = true
  try {
    const data = await orderApi.stats()
    buildCards(data || {})
  } catch {
    buildCards({})
  } finally {
    statsLoading.value = false
  }
}

// ============ 自提点下拉（筛选用） ============
const pickupPoints = ref([])
async function loadPickupPoints() {
  try {
    const data = await pickupApi.list({ per_page: 200 })
    pickupPoints.value = data?.list || []
  } catch {
    pickupPoints.value = []
  }
}

// ============ 列表 + 筛选 + 分页 ============
const listLoading = ref(false)
const rows = ref([])
const total = ref(0)
const filters = reactive({
  status: '',
  fulfillment_type: '',
  pickup_point_id: '',
  keyword: '',
  dateRange: [], // [start, end]
})
const page = ref(1)
const pageSize = ref(15)

function buildParams() {
  const p = {
    page: page.value,
    per_page: pageSize.value,
  }
  if (filters.status) p.status = filters.status
  if (filters.fulfillment_type) p.fulfillment_type = filters.fulfillment_type
  if (filters.pickup_point_id) p.pickup_point_id = filters.pickup_point_id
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
    const data = await orderApi.list(buildParams())
    rows.value = data?.list || []
    total.value = data?.total || 0
  } catch {
    rows.value = []
    total.value = 0
  } finally {
    listLoading.value = false
  }
}

// 状态 tab 切换 → 回到第 1 页重查
function onStatusTab(val) {
  filters.status = val
  page.value = 1
  loadList()
}
// 点「查询」
function onSearch() {
  page.value = 1
  loadList()
}
// 点「重置」
function onReset() {
  filters.status = ''
  filters.fulfillment_type = ''
  filters.pickup_point_id = ''
  filters.keyword = ''
  filters.dateRange = []
  page.value = 1
  loadList()
}
// 分页
function onPageChange(p) {
  page.value = p
  loadList()
}
function onSizeChange(s) {
  pageSize.value = s
  page.value = 1
  loadList()
}

// items 概要 → 简短文案
function itemsBrief(row) {
  const arr = row.items_summary || []
  if (!arr.length) return '-'
  const first = arr[0]
  const head = `${first.product_name || ''}${
    first.spec_name ? '（' + first.spec_name + '）' : ''
  } ×${first.quantity}`
  return arr.length > 1 ? `${head} 等${arr.length}种` : head
}

// ============ 运营操作：按钮可用性判定（与后端 OrderService 守卫一致） ============
function canShip(row) {
  return row.fulfillment_type === 'delivery' && row.status === 'paid'
}
function canArrive(row) {
  return (
    (row.fulfillment_type === 'pickup' && row.status === 'paid') ||
    (row.fulfillment_type === 'delivery' && row.status === 'delivering')
  )
}
function canRefund(row) {
  return ['paid', 'arrived', 'picked', 'delivering', 'completed'].includes(
    row.status,
  )
}

const opLoadingId = ref(null) // 正在执行操作的行 id（禁用按钮防抖）

// 操作成功后刷新列表 + 统计；若抽屉正展示同一单则刷新详情
async function afterOp(row) {
  await Promise.all([loadList(), loadStats()])
  if (drawerVisible.value && detail.value?.id === row.id) await openDetail(row)
}

// 发货：弹小对话框填快递公司 / 单号（均选填，配送单用）
const EXPRESS_OPTIONS = [
  { value: 'shunfeng', label: '顺丰速运' },
  { value: 'zhongtong', label: '中通快递' },
  { value: 'yuantong', label: '圆通速递' },
  { value: 'yunda', label: '韵达快递' },
  { value: 'jd', label: '京东物流' },
]
const shipDialogVisible = ref(false)
const shipSubmitting = ref(false)
const shipTarget = ref(null) // 当前要发货的订单行
const shipForm = reactive({ express_company: '', express_no: '' })

function doShip(row) {
  shipTarget.value = row
  shipForm.express_company = ''
  shipForm.express_no = ''
  shipDialogVisible.value = true
}

async function submitShip() {
  const row = shipTarget.value
  if (!row) return
  const payload = {}
  const company = (shipForm.express_company || '').trim()
  const no = (shipForm.express_no || '').trim()
  if (company) payload.express_company = company
  if (no) payload.express_no = no

  opLoadingId.value = row.id
  shipSubmitting.value = true
  try {
    await orderApi.ship(row.id, payload)
    ElMessage.success('已发货')
    shipDialogVisible.value = false
    await afterOp(row)
  } catch {
    // 失败已由 request 弹窗
  } finally {
    opLoadingId.value = null
    shipSubmitting.value = false
  }
}

// 到货
async function doArrive(row) {
  const tip =
    row.fulfillment_type === 'pickup'
      ? `确认订单「${row.order_no}」已到自提点？状态将变为「已到货（待自提）」。`
      : `确认配送单「${row.order_no}」已送达？状态将变为「已到货」。`
  try {
    await ElMessageBox.confirm(tip, '到货确认', {
      type: 'warning',
      confirmButtonText: '确认到货',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  opLoadingId.value = row.id
  try {
    await orderApi.arrive(row.id)
    ElMessage.success('已到货')
    await afterOp(row)
  } catch {
    // ignore
  } finally {
    opLoadingId.value = null
  }
}

// 退款（输 reason，确认弹窗）
async function doRefund(row) {
  let reason = ''
  try {
    const { value } = await ElMessageBox.prompt(
      `确认对订单「${row.order_no}」（实付 ¥${money(
        row.pay_amount,
      )}）退款？将回滚库存并退回余额，操作不可撤销。`,
      '退款确认',
      {
        type: 'warning',
        confirmButtonText: '确认退款',
        cancelButtonText: '取消',
        inputPlaceholder: '请输入退款原因（选填，最多200字）',
        inputType: 'textarea',
        inputValidator: (v) =>
          !v || v.length <= 200 ? true : '退款原因不能超过200字',
      },
    )
    reason = value || ''
  } catch {
    return
  }
  opLoadingId.value = row.id
  try {
    await orderApi.refund(row.id, { reason })
    ElMessage.success('已退款')
    await afterOp(row)
  } catch {
    // ignore
  } finally {
    opLoadingId.value = null
  }
}

// 按团到货（全局操作，输 group_buy_id）
const groupDialogVisible = ref(false)
const groupBuyId = ref('')
const groupSubmitting = ref(false)
function openGroupDialog() {
  groupBuyId.value = ''
  groupDialogVisible.value = true
}
async function submitArriveByGroup() {
  const id = Number(groupBuyId.value)
  if (!id || id < 1) {
    ElMessage.warning('请输入有效的团购 ID')
    return
  }
  groupSubmitting.value = true
  try {
    const data = await orderApi.arriveByGroupBuy({ group_buy_id: id })
    ElMessage.success(`已标记 ${data?.updated ?? 0} 笔自提单到货`)
    groupDialogVisible.value = false
    await Promise.all([loadList(), loadStats()])
  } catch {
    // ignore
  } finally {
    groupSubmitting.value = false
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
    const data = await orderApi.show(row.id)
    detail.value = data
  } catch {
    detail.value = null
  } finally {
    detailLoading.value = false
  }
}

// 详情里的时间线节点（按发生顺序，命中即 success）
const timelineItems = computed(() => {
  const d = detail.value
  if (!d) return []
  const tl = d.timeline || {}
  const items = [
    { key: 'created', label: '下单', at: tl.created_at },
    { key: 'paid', label: '支付', at: tl.paid_at },
  ]
  if (d.fulfillment_type === 'delivery') {
    items.push({ key: 'delivering', label: '发货 / 配送', at: null, hint: true })
  }
  items.push({ key: 'picked', label: '自提核销 / 到货', at: tl.picked_at })
  if (d.status === 'refunded') {
    items.push({ key: 'refunded', label: '已退款', at: null, danger: true })
  }
  if (d.status === 'cancelled') {
    items.push({ key: 'cancelled', label: '已取消', at: null, danger: true })
  }
  return items
})
// 当前详情可执行的操作（复用行判定）
const detailRow = computed(() => {
  const d = detail.value
  if (!d) return null
  return {
    id: d.id,
    order_no: d.order_no,
    status: d.status,
    fulfillment_type: d.fulfillment_type,
    pay_amount: d.amount?.pay_amount,
  }
})

onMounted(() => {
  loadStats()
  loadPickupPoints()
  loadList()
})
</script>

<template>
  <div class="orders-page">
    <!-- 统计卡片 -->
    <el-row v-loading="statsLoading" :gutter="16" class="stat-row">
      <el-col
        v-for="(c, i) in cards"
        :key="i"
        :xs="12"
        :sm="8"
        :md="6"
        :lg="6"
        :xl="3"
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
        <el-form-item label="履约方式">
          <el-select
            v-model="filters.fulfillment_type"
            placeholder="全部"
            clearable
            style="width: 130px"
          >
            <el-option label="自提" value="pickup" />
            <el-option label="配送" value="delivery" />
          </el-select>
        </el-form-item>
        <el-form-item label="自提点">
          <el-select
            v-model="filters.pickup_point_id"
            placeholder="全部自提点"
            clearable
            filterable
            style="width: 200px"
          >
            <el-option
              v-for="p in pickupPoints"
              :key="p.id"
              :label="p.name"
              :value="p.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="关键词">
          <el-input
            v-model="filters.keyword"
            placeholder="订单号"
            clearable
            style="width: 200px"
            @keyup.enter="onSearch"
          />
        </el-form-item>
        <el-form-item label="下单时间">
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
          <el-button type="success" @click="openGroupDialog">按团到货</el-button>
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
        empty-text="暂无订单数据"
      >
        <el-table-column label="订单号" min-width="160">
          <template #default="{ row }">
            <el-link type="primary" :underline="false" @click="openDetail(row)">
              {{ row.order_no }}
            </el-link>
          </template>
        </el-table-column>
        <el-table-column label="买家" min-width="140">
          <template #default="{ row }">
            <div class="cell-user">
              <span>{{ row.user_nickname || '匿名用户' }}</span>
              <span v-if="row.user_phone" class="muted">{{
                row.user_phone
              }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="商品" min-width="200">
          <template #default="{ row }">
            <span class="ellipsis">{{ itemsBrief(row) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="实付金额" min-width="110" align="right">
          <template #default="{ row }">
            <span class="amount">¥{{ money(row.pay_amount) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="履约方式" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="fulfillType(row.fulfillment_type)" effect="light">
              {{ fulfillLabel(row.fulfillment_type) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="自提点" min-width="150">
          <template #default="{ row }">
            <span>{{ row.pickup_point_name || '—' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)" effect="dark">
              {{ statusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="下单时间" width="170">
          <template #default="{ row }">
            <span class="muted">{{ fmt(row.created_at) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="252" fixed="right" align="center">
          <template #default="{ row }">
            <el-button size="small" text type="primary" @click="openDetail(row)">
              详情
            </el-button>
            <el-button
              size="small"
              type="primary"
              :disabled="!canShip(row) || opLoadingId === row.id"
              @click="doShip(row)"
            >
              发货
            </el-button>
            <el-button
              size="small"
              type="success"
              :disabled="!canArrive(row) || opLoadingId === row.id"
              @click="doArrive(row)"
            >
              到货
            </el-button>
            <el-button
              size="small"
              type="danger"
              :disabled="!canRefund(row) || opLoadingId === row.id"
              @click="doRefund(row)"
            >
              退款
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
      title="订单详情"
      size="560px"
      :destroy-on-close="true"
    >
      <div v-loading="detailLoading">
        <template v-if="detail">
          <!-- 基本信息 -->
          <div class="detail-head">
            <div class="detail-head__no">{{ detail.order_no }}</div>
            <el-tag :type="statusType(detail.status)" effect="dark" size="large">
              {{ statusLabel(detail.status) }}
            </el-tag>
          </div>

          <el-descriptions :column="2" border size="small" class="detail-desc">
            <el-descriptions-item label="履约方式">
              <el-tag
                :type="fulfillType(detail.fulfillment_type)"
                effect="light"
                size="small"
              >
                {{ fulfillLabel(detail.fulfillment_type) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="支付方式">
              {{ detail.pay_method || '未支付' }}
            </el-descriptions-item>
            <el-descriptions-item label="买家">
              {{ detail.user?.nickname || '匿名用户' }}
            </el-descriptions-item>
            <el-descriptions-item label="买家电话">
              {{ detail.user?.phone || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="团购">
              {{ detail.group_buy?.title || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="自提点">
              {{ detail.pickup_point?.name || '—' }}
            </el-descriptions-item>
            <el-descriptions-item
              v-if="detail.fulfillment_type === 'delivery'"
              label="配送地址"
              :span="2"
            >
              {{ detail.delivery_address || '—' }}
            </el-descriptions-item>
            <el-descriptions-item
              v-if="detail.express_company || detail.express_no"
              label="物流信息"
              :span="2"
            >
              <span class="express-info">
                <el-tag
                  v-if="detail.express_company"
                  type="warning"
                  effect="light"
                  size="small"
                >
                  {{ expressLabel(detail.express_company) }}
                </el-tag>
                <span v-if="detail.express_no" class="express-no">{{
                  detail.express_no
                }}</span>
              </span>
            </el-descriptions-item>
            <el-descriptions-item label="自提核销码" :span="2">
              <span class="pickup-code">{{ detail.pickup_code || '—' }}</span>
            </el-descriptions-item>
            <el-descriptions-item v-if="detail.remark" label="备注" :span="2">
              {{ detail.remark }}
            </el-descriptions-item>
          </el-descriptions>

          <!-- 商品明细 -->
          <div class="section-title">商品明细</div>
          <el-table :data="detail.items || []" size="small" border>
            <el-table-column label="商品" min-width="160">
              <template #default="{ row }">
                <div class="goods-cell">
                  <el-image
                    v-if="row.image"
                    :src="row.image"
                    fit="cover"
                    class="goods-img"
                  />
                  <div class="goods-meta">
                    <div class="ellipsis">{{ row.product_name }}</div>
                    <div class="muted small">{{ row.spec_name }}</div>
                  </div>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="单价" width="90" align="right">
              <template #default="{ row }">¥{{ money(row.price) }}</template>
            </el-table-column>
            <el-table-column
              label="数量"
              width="60"
              align="center"
              prop="quantity"
            />
            <el-table-column label="小计" width="90" align="right">
              <template #default="{ row }">¥{{ money(row.subtotal) }}</template>
            </el-table-column>
          </el-table>

          <!-- 金额明细 -->
          <div class="section-title">金额明细</div>
          <div class="amount-box">
            <div class="amount-row">
              <span>商品金额</span
              ><span>¥{{ money(detail.amount?.goods_amount) }}</span>
            </div>
            <div class="amount-row">
              <span>配送费</span
              ><span>¥{{ money(detail.amount?.delivery_fee) }}</span>
            </div>
            <div class="amount-row">
              <span>团长佣金</span
              ><span>¥{{ money(detail.amount?.leader_commission) }}</span>
            </div>
            <el-divider class="amount-divider" />
            <div class="amount-row amount-row--total">
              <span>实付金额</span
              ><span class="amount">¥{{ money(detail.amount?.pay_amount) }}</span>
            </div>
          </div>

          <!-- 状态时间线 -->
          <div class="section-title">状态时间线</div>
          <el-timeline class="detail-timeline">
            <el-timeline-item
              v-for="item in timelineItems"
              :key="item.key"
              :type="item.danger ? 'danger' : item.at ? 'success' : 'info'"
              :hollow="!item.at && !item.danger"
              :timestamp="
                item.at ? fmt(item.at) : item.hint ? '系统流转节点' : '未发生'
              "
            >
              {{ item.label }}
            </el-timeline-item>
          </el-timeline>

          <!-- 抽屉内操作按钮 -->
          <div class="drawer-actions">
            <el-button
              type="primary"
              :disabled="
                !detailRow || !canShip(detailRow) || opLoadingId === detailRow.id
              "
              @click="doShip(detailRow)"
            >
              发货
            </el-button>
            <el-button
              type="success"
              :disabled="
                !detailRow ||
                !canArrive(detailRow) ||
                opLoadingId === detailRow.id
              "
              @click="doArrive(detailRow)"
            >
              到货
            </el-button>
            <el-button
              type="danger"
              :disabled="
                !detailRow ||
                !canRefund(detailRow) ||
                opLoadingId === detailRow.id
              "
              @click="doRefund(detailRow)"
            >
              退款
            </el-button>
          </div>
        </template>
        <el-empty v-else-if="!detailLoading" description="未获取到订单详情" />
      </div>
    </el-drawer>

    <!-- 按团到货弹窗 -->
    <el-dialog v-model="groupDialogVisible" title="按团购批量到货" width="420px">
      <el-alert
        type="info"
        :closable="false"
        class="group-alert"
        title="输入团购 ID，将该团购下所有「已支付自提单」一键标记为已到货。"
      />
      <el-form label-width="90px">
        <el-form-item label="团购 ID">
          <el-input
            v-model="groupBuyId"
            type="number"
            placeholder="请输入团购 group_buy_id"
            :min="1"
            @keyup.enter="submitArriveByGroup"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="groupDialogVisible = false">取消</el-button>
        <el-button
          type="success"
          :loading="groupSubmitting"
          @click="submitArriveByGroup"
        >
          确认到货
        </el-button>
      </template>
    </el-dialog>

    <!-- 发货弹窗（配送单：填快递公司 / 单号，均选填） -->
    <el-dialog v-model="shipDialogVisible" title="配送单发货" width="440px">
      <el-alert
        type="info"
        :closable="false"
        class="ship-alert"
        :title="`订单「${shipTarget?.order_no || ''}」发货后状态将变为「配送中」。快递信息可不填。`"
      />
      <el-form label-width="90px" @submit.prevent>
        <el-form-item label="快递公司">
          <el-select
            v-model="shipForm.express_company"
            placeholder="选择或输入快递公司（选填）"
            clearable
            filterable
            allow-create
            default-first-option
            style="width: 100%"
          >
            <el-option
              v-for="o in EXPRESS_OPTIONS"
              :key="o.value"
              :label="o.label"
              :value="o.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="快递单号">
          <el-input
            v-model="shipForm.express_no"
            placeholder="请输入快递单号（选填）"
            clearable
            maxlength="50"
            @keyup.enter="submitShip"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="shipDialogVisible = false">取消</el-button>
        <el-button
          type="primary"
          :loading="shipSubmitting"
          @click="submitShip"
        >
          确认发货
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.orders-page {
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
/* 详情抽屉 */
.detail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}
.detail-head__no {
  font-size: 18px;
  font-weight: 700;
  color: #1f2d3d;
}
.detail-desc {
  margin-bottom: 8px;
}
.pickup-code {
  font-family: 'Courier New', monospace;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 2px;
  color: #3366ff;
}
.express-info {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.express-no {
  font-family: 'Courier New', monospace;
  font-weight: 600;
  letter-spacing: 1px;
  color: #1f2d3d;
}
.section-title {
  margin: 18px 0 10px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2d3d;
  padding-left: 8px;
  border-left: 3px solid #3366ff;
}
.goods-cell {
  display: flex;
  align-items: center;
  gap: 8px;
}
.goods-img {
  width: 40px;
  height: 40px;
  border-radius: 6px;
  flex: 0 0 40px;
}
.goods-meta {
  min-width: 0;
}
.amount-box {
  background: #f7f9fc;
  border-radius: 8px;
  padding: 12px 16px;
}
.amount-row {
  display: flex;
  justify-content: space-between;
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
.drawer-actions {
  display: flex;
  gap: 12px;
  margin-top: 24px;
  padding-top: 16px;
  border-top: 1px solid #ebeef5;
}
.group-alert {
  margin-bottom: 16px;
}
.ship-alert {
  margin-bottom: 16px;
}
</style>
