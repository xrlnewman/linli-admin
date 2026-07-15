<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Search, Refresh, Picture as IconPicture } from '@element-plus/icons-vue'
import dayjs from 'dayjs'
import { groupBuyApi, productApi } from '@/api'
import StatCard from '@/components/StatCard.vue'

// ============ 状态字典 ============
const STATUS_MAP = {
  draft: { label: '草稿', type: 'info' },
  active: { label: '进行中', type: 'success' },
  closed: { label: '已截单', type: 'warning' },
  finished: { label: '已完成', type: 'primary' },
  cancelled: { label: '已取消', type: 'danger' },
}
const LAUNCHER_MAP = {
  platform: { label: '平台', type: 'primary' },
  leader: { label: '团长', type: 'warning' },
}
const statusInfo = (s) => STATUS_MAP[s] || { label: s || '-', type: 'info' }
const launcherInfo = (t) => LAUNCHER_MAP[t] || { label: t || '-', type: 'info' }

function fmtDateTime(v) {
  return v ? dayjs(v).format('YYYY-MM-DD HH:mm') : '-'
}

// ============ 列表 ============
const loading = ref(false)
const rows = ref([])
const total = ref(0)

const query = reactive({
  keyword: '',
  status: null,
  launcher_type: null,
  page: 1,
  per_page: 10,
})

const stats = reactive({ total: 0, active: 0, draft: 0, closed: 0 })

async function loadStats() {
  try {
    const [all, act, dft, cls] = await Promise.all([
      groupBuyApi.list({ page: 1, per_page: 1 }),
      groupBuyApi.list({ page: 1, per_page: 1, status: 'active' }),
      groupBuyApi.list({ page: 1, per_page: 1, status: 'draft' }),
      groupBuyApi.list({ page: 1, per_page: 1, status: 'closed' }),
    ])
    stats.total = all?.total ?? 0
    stats.active = act?.total ?? 0
    stats.draft = dft?.total ?? 0
    stats.closed = cls?.total ?? 0
  } catch {
    // ignore
  }
}

async function loadList() {
  loading.value = true
  try {
    const params = { page: query.page, per_page: query.per_page }
    if (query.keyword) params.keyword = query.keyword
    if (query.status) params.status = query.status
    if (query.launcher_type) params.launcher_type = query.launcher_type
    const res = await groupBuyApi.list(params)
    rows.value = res?.list || []
    total.value = res?.total || 0
  } catch {
    rows.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  query.page = 1
  loadList()
  loadStats()
}
function handleReset() {
  query.keyword = ''
  query.status = null
  query.launcher_type = null
  query.page = 1
  loadList()
  loadStats()
}
function handlePageChange(p) {
  query.page = p
  loadList()
}
function handleSizeChange(s) {
  query.per_page = s
  query.page = 1
  loadList()
}

// ============ 商品候选（开团选品） ============
const products = ref([])
const productLoading = ref(false)
async function searchProducts(kw) {
  productLoading.value = true
  try {
    // 只在上架商品中选品
    const res = await productApi.list({ keyword: kw || '', status: 1, per_page: 30, page: 1 })
    products.value = res?.list || []
  } catch {
    products.value = []
  } finally {
    productLoading.value = false
  }
}

// ============ 新增 / 编辑弹窗 ============
const dialogVisible = ref(false)
const dialogMode = ref('create') // create | edit
const submitting = ref(false)
const formRef = ref(null)
// 当前编辑的团购原始状态（控制可编辑范围）
const editingStatus = ref('draft')

const form = reactive({
  id: null,
  product_id: null,
  launcher_type: 'platform',
  title: '',
  cover: '',
  allow_pickup: true,
  allow_delivery: true,
  min_count: 0,
  start_at: '',
  end_at: '',
  deliver_at: '',
  // 每个 SKU：product_sku_id / spec_name / market_price(参考) / group_price / stock / limit_per_user / sold
  skus: [],
})

// 仅草稿可改全部；active 仅允许改「起止/送达时间 + 各 SKU 库存」
const isDraft = computed(() => dialogMode.value === 'create' || editingStatus.value === 'draft')
const isActiveEdit = computed(() => dialogMode.value === 'edit' && editingStatus.value === 'active')

const dialogTitle = computed(() => {
  if (dialogMode.value === 'create') return '新增开团'
  return editingStatus.value === 'active' ? '编辑团购（进行中·限改时间/库存）' : '编辑团购'
})

const rules = {
  product_id: [{ required: true, message: '请选择商品', trigger: 'change' }],
  launcher_type: [{ required: true, message: '请选择发起方', trigger: 'change' }],
  title: [{ required: true, message: '请输入团购标题', trigger: 'blur' }],
  start_at: [{ required: true, message: '请选择开始时间', trigger: 'change' }],
  end_at: [{ required: true, message: '请选择结束时间', trigger: 'change' }],
}

function resetForm() {
  form.id = null
  form.product_id = null
  form.launcher_type = 'platform'
  form.title = ''
  form.cover = ''
  form.allow_pickup = true
  form.allow_delivery = true
  form.min_count = 0
  form.start_at = ''
  form.end_at = ''
  form.deliver_at = ''
  form.skus = []
  editingStatus.value = 'draft'
  formRef.value?.clearValidate?.()
}

function fillSampleCover() {
  const seed = 'linli' + Math.floor(Math.random() * 100000)
  form.cover = `https://picsum.photos/seed/${seed}/400/400`
}

// 选中商品 → 带出其 SKU 列表作为团购 SKU 模板
async function onProductChange(pid) {
  if (!pid) {
    form.skus = []
    return
  }
  try {
    const d = await productApi.show(pid)
    // 标题/封面在新建时给个默认值，方便用户
    if (dialogMode.value === 'create') {
      if (!form.title) form.title = `【限时团】${d.name}`
      if (!form.cover) form.cover = (d.images && d.images[0]) || ''
    }
    form.skus = (d.skus || []).map((s) => ({
      product_sku_id: s.id,
      spec_name: s.spec_name,
      market_price: s.market_price != null ? Number(s.market_price) : 0,
      group_price: null,
      stock: s.stock ?? 0,
      limit_per_user: 0,
      sold: 0,
    }))
    if (!form.skus.length) {
      ElMessage.warning('该商品暂无规格，无法开团')
    }
  } catch {
    form.skus = []
  }
}

function openCreate() {
  dialogMode.value = 'create'
  resetForm()
  searchProducts('')
  dialogVisible.value = true
}

async function openEdit(row) {
  dialogMode.value = 'edit'
  resetForm()
  dialogVisible.value = true
  try {
    const d = await groupBuyApi.show(row.id)
    editingStatus.value = d.status
    form.id = d.id
    form.product_id = d.product_id
    form.launcher_type = d.launcher_type
    form.title = d.title
    form.cover = d.cover || ''
    form.allow_pickup = !!d.allow_pickup
    form.allow_delivery = !!d.allow_delivery
    form.min_count = d.min_count ?? 0
    form.start_at = d.start_at ? dayjs(d.start_at).format('YYYY-MM-DD HH:mm:ss') : ''
    form.end_at = d.end_at ? dayjs(d.end_at).format('YYYY-MM-DD HH:mm:ss') : ''
    form.deliver_at = d.deliver_at ? dayjs(d.deliver_at).format('YYYY-MM-DD HH:mm:ss') : ''
    // 参考市场价取自关联 product.skus
    const priceMap = {}
    ;(d.product?.skus || []).forEach((ps) => {
      priceMap[ps.id] = ps.market_price != null ? Number(ps.market_price) : 0
    })
    form.skus = (d.skus || []).map((s) => ({
      product_sku_id: s.product_sku_id,
      spec_name: s.spec_name,
      market_price: priceMap[s.product_sku_id] ?? 0,
      group_price: s.group_price != null ? Number(s.group_price) : null,
      stock: s.stock ?? 0,
      limit_per_user: s.limit_per_user ?? 0,
      sold: s.sold ?? 0,
    }))
    // 编辑态商品已固定，下拉至少要能显示其名称
    if (d.product) {
      products.value = [{ id: d.product.id, name: d.product.name }]
    }
  } catch {
    dialogVisible.value = false
  }
}

// 校验团购 SKU
function validateSkus() {
  if (!form.skus.length) {
    ElMessage.warning('请先选择商品并设置至少 1 个规格的团购价')
    return false
  }
  for (let i = 0; i < form.skus.length; i++) {
    const s = form.skus[i]
    const tag = s.spec_name || `第 ${i + 1} 行`
    if (s.group_price == null || Number(s.group_price) <= 0) {
      ElMessage.warning(`「${tag}」团购价需大于 0`)
      return false
    }
    if (Number(s.group_price) > Number(s.market_price)) {
      ElMessage.warning(`「${tag}」团购价 ¥${s.group_price} 不能高于市场价 ¥${s.market_price}`)
      return false
    }
    if (s.stock == null || Number(s.stock) < 0) {
      ElMessage.warning(`「${tag}」库存不能为负`)
      return false
    }
    if (s.limit_per_user == null || Number(s.limit_per_user) < 0) {
      ElMessage.warning(`「${tag}」限购数不能为负`)
      return false
    }
  }
  return true
}

function validateTimes() {
  if (form.start_at && form.end_at && dayjs(form.end_at).isBefore(dayjs(form.start_at))) {
    ElMessage.warning('结束时间不能早于开始时间')
    return false
  }
  if (form.deliver_at && form.end_at && dayjs(form.deliver_at).isBefore(dayjs(form.start_at))) {
    ElMessage.warning('送达时间不应早于开始时间')
    return false
  }
  return true
}

async function handleSubmit() {
  const ok = await formRef.value.validate().catch(() => false)
  if (!ok) return
  if (!validateTimes()) return
  if (!validateSkus()) return

  let payload
  if (isActiveEdit.value) {
    // 进行中：仅提交时间 + 各 SKU 库存（避免误改价格/规格）
    payload = {
      start_at: form.start_at,
      end_at: form.end_at,
      deliver_at: form.deliver_at || null,
      skus: form.skus.map((s) => ({
        product_sku_id: s.product_sku_id,
        stock: Number(s.stock) || 0,
      })),
    }
  } else {
    payload = {
      product_id: form.product_id,
      launcher_type: form.launcher_type,
      title: form.title.trim(),
      cover: form.cover || '',
      allow_pickup: form.allow_pickup,
      allow_delivery: form.allow_delivery,
      min_count: Number(form.min_count) || 0,
      start_at: form.start_at,
      end_at: form.end_at,
      deliver_at: form.deliver_at || null,
      skus: form.skus.map((s) => ({
        product_sku_id: s.product_sku_id,
        spec_name: s.spec_name,
        group_price: Number(s.group_price),
        stock: Number(s.stock) || 0,
        limit_per_user: Number(s.limit_per_user) || 0,
      })),
    }
  }

  submitting.value = true
  try {
    if (dialogMode.value === 'create') {
      await groupBuyApi.create(payload)
      ElMessage.success('开团创建成功（草稿）')
    } else {
      await groupBuyApi.update(form.id, payload)
      ElMessage.success('保存成功')
    }
    dialogVisible.value = false
    loadList()
    loadStats()
  } catch {
    // ignore
  } finally {
    submitting.value = false
  }
}

// ============ 发布 / 截单 / 删除 ============
async function handlePublish(row) {
  try {
    await ElMessageBox.confirm(`确定发布团购「${row.title}」吗？发布后用户即可下单。`, '发布确认', {
      type: 'warning',
      confirmButtonText: '发布',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  try {
    await groupBuyApi.publish(row.id)
    ElMessage.success('已发布')
    loadList()
    loadStats()
  } catch {
    // ignore
  }
}

async function handleClose(row) {
  try {
    await ElMessageBox.confirm(`确定对「${row.title}」截单吗？截单后停止接单。`, '截单确认', {
      type: 'warning',
      confirmButtonText: '截单',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  try {
    await groupBuyApi.close(row.id)
    ElMessage.success('已截单')
    loadList()
    loadStats()
  } catch {
    // ignore
  }
}

async function handleDelete(row) {
  if (row.status !== 'draft') {
    ElMessage.warning('仅草稿状态的团购可删除')
    return
  }
  try {
    await ElMessageBox.confirm(`确定删除草稿团购「${row.title}」吗？该操作不可恢复。`, '删除确认', {
      type: 'error',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  try {
    await groupBuyApi.remove(row.id)
    ElMessage.success('已删除')
    if (rows.value.length === 1 && query.page > 1) query.page -= 1
    loadList()
    loadStats()
  } catch {
    // ignore
  }
}

// ============ 详情查看 ============
const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref(null)
async function openDetail(row) {
  detailVisible.value = true
  detailLoading.value = true
  detail.value = null
  try {
    detail.value = await groupBuyApi.show(row.id)
  } catch {
    detailVisible.value = false
  } finally {
    detailLoading.value = false
  }
}

onMounted(() => {
  loadList()
  loadStats()
})
</script>

<template>
  <div class="page">
    <!-- 统计卡片 -->
    <el-row :gutter="16" class="stat-row">
      <el-col :xs="12" :sm="12" :md="6">
        <StatCard label="团购总数" :value="stats.total" icon="Sell" theme="primary" sub="全部团购活动" />
      </el-col>
      <el-col :xs="12" :sm="12" :md="6">
        <StatCard label="进行中" :value="stats.active" icon="AlarmClock" theme="success" sub="status = active" />
      </el-col>
      <el-col :xs="12" :sm="12" :md="6">
        <StatCard label="草稿" :value="stats.draft" icon="Edit" theme="info" sub="status = draft" />
      </el-col>
      <el-col :xs="12" :sm="12" :md="6">
        <StatCard label="已截单" :value="stats.closed" icon="CircleClose" theme="warning" sub="status = closed" />
      </el-col>
    </el-row>

    <!-- 筛选 + 操作 -->
    <el-card shadow="never" class="card">
      <div class="toolbar">
        <div class="filters">
          <el-input
            v-model="query.keyword"
            placeholder="搜索团购标题"
            clearable
            class="f-item"
            :prefix-icon="Search"
            @keyup.enter="handleSearch"
            @clear="handleSearch"
          />
          <el-select v-model="query.status" placeholder="全部状态" clearable class="f-item" @change="handleSearch">
            <el-option v-for="(v, k) in STATUS_MAP" :key="k" :label="v.label" :value="k" />
          </el-select>
          <el-select v-model="query.launcher_type" placeholder="全部发起方" clearable class="f-item" @change="handleSearch">
            <el-option v-for="(v, k) in LAUNCHER_MAP" :key="k" :label="v.label" :value="k" />
          </el-select>
          <el-button :icon="Search" type="primary" @click="handleSearch">查询</el-button>
          <el-button :icon="Refresh" @click="handleReset">重置</el-button>
        </div>
        <el-button type="primary" :icon="Plus" @click="openCreate">新增开团</el-button>
      </div>

      <!-- 表格 -->
      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        class="table"
        :header-cell-style="{ background: '#f7f9fc', color: '#1f2d3d' }"
      >
        <el-table-column label="封面" width="80" align="center">
          <template #default="{ row }">
            <el-image
              :src="row.cover"
              :preview-src-list="row.cover ? [row.cover] : []"
              fit="cover"
              preview-teleported
              class="thumb"
            >
              <template #error>
                <div class="thumb thumb--ph"><el-icon><IconPicture /></el-icon></div>
              </template>
            </el-image>
          </template>
        </el-table-column>
        <el-table-column prop="title" label="标题" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">
            <div class="cell-name">{{ row.title }}</div>
            <el-tag :type="launcherInfo(row.launcher_type).type" size="small" effect="plain" class="cell-launcher">
              {{ launcherInfo(row.launcher_type).label }}发起
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="关联商品" min-width="130" show-overflow-tooltip>
          <template #default="{ row }">{{ row.product_name || '-' }}</template>
        </el-table-column>
        <el-table-column label="起止时间" min-width="180" align="center">
          <template #default="{ row }">
            <div class="cell-time">{{ fmtDateTime(row.start_at) }}</div>
            <div class="cell-time">~ {{ fmtDateTime(row.end_at) }}</div>
          </template>
        </el-table-column>
        <el-table-column label="团购价" min-width="120" align="center">
          <template #default="{ row }">
            <span class="cell-price">
              ¥ {{ row.price_min ?? '-' }}<span v-if="row.price_max != null && row.price_max !== row.price_min"> ~ {{ row.price_max }}</span>
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="sold" label="已售" width="80" align="center" />
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="statusInfo(row.status).type" effect="light">{{ statusInfo(row.status).label }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="280" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="openDetail(row)">详情</el-button>
            <el-button link type="primary" size="small" @click="openEdit(row)">编辑</el-button>
            <el-button
              v-if="row.status === 'draft'"
              link
              type="success"
              size="small"
              @click="handlePublish(row)"
            >发布</el-button>
            <el-button
              v-if="row.status === 'active'"
              link
              type="warning"
              size="small"
              @click="handleClose(row)"
            >截单</el-button>
            <el-button
              v-if="row.status === 'draft'"
              link
              type="danger"
              size="small"
              @click="handleDelete(row)"
            >删除</el-button>
          </template>
        </el-table-column>

        <template #empty>
          <el-empty description="暂无团购数据" :image-size="110" />
        </template>
      </el-table>

      <!-- 分页 -->
      <div class="pager">
        <el-pagination
          background
          layout="total, sizes, prev, pager, next, jumper"
          :total="total"
          :current-page="query.page"
          :page-size="query.per_page"
          :page-sizes="[10, 15, 20, 50]"
          @current-change="handlePageChange"
          @size-change="handleSizeChange"
        />
      </div>
    </el-card>

    <!-- 新增 / 编辑弹窗 -->
    <el-dialog
      v-model="dialogVisible"
      :title="dialogTitle"
      width="880px"
      top="5vh"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-alert
        v-if="isActiveEdit"
        type="warning"
        :closable="false"
        show-icon
        title="进行中的团购仅可修改「起止/送达时间」与各规格「库存」，其余字段已锁定。"
        class="edit-tip"
      />
      <el-form ref="formRef" :model="form" :rules="rules" label-width="92px" class="form">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="选择商品" prop="product_id">
              <el-select
                v-model="form.product_id"
                placeholder="搜索并选择上架商品"
                filterable
                remote
                :remote-method="searchProducts"
                :loading="productLoading"
                :disabled="!isDraft"
                class="full"
                @change="onProductChange"
              >
                <el-option v-for="p in products" :key="p.id" :label="p.name" :value="p.id" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="发起方" prop="launcher_type">
              <el-select v-model="form.launcher_type" :disabled="!isDraft" class="full">
                <el-option label="平台" value="platform" />
                <el-option label="团长" value="leader" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item label="团购标题" prop="title">
          <el-input v-model="form.title" :disabled="!isDraft" placeholder="请输入团购标题" maxlength="60" show-word-limit />
        </el-form-item>

        <el-form-item label="封面图">
          <div class="cover-block">
            <el-image
              v-if="form.cover"
              :src="form.cover"
              fit="cover"
              :preview-src-list="[form.cover]"
              preview-teleported
              class="cover-thumb"
            >
              <template #error>
                <div class="cover-thumb cover-thumb--ph"><el-icon><IconPicture /></el-icon></div>
              </template>
            </el-image>
            <div v-else class="cover-thumb cover-thumb--ph"><el-icon><IconPicture /></el-icon></div>
            <div class="cover-input">
              <el-input v-model="form.cover" :disabled="!isDraft" placeholder="封面图 URL" />
              <el-button :disabled="!isDraft" @click="fillSampleCover">示例图</el-button>
            </div>
          </div>
        </el-form-item>

        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="成团人数">
              <el-input-number v-model="form.min_count" :min="0" :disabled="!isDraft" controls-position="right" class="full" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="支持自提">
              <el-switch v-model="form.allow_pickup" :disabled="!isDraft" inline-prompt active-text="是" inactive-text="否" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="支持配送">
              <el-switch v-model="form.allow_delivery" :disabled="!isDraft" inline-prompt active-text="是" inactive-text="否" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="开始时间" prop="start_at">
              <el-date-picker
                v-model="form.start_at"
                type="datetime"
                placeholder="开始时间"
                value-format="YYYY-MM-DD HH:mm:ss"
                class="full"
              />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="结束时间" prop="end_at">
              <el-date-picker
                v-model="form.end_at"
                type="datetime"
                placeholder="结束时间"
                value-format="YYYY-MM-DD HH:mm:ss"
                class="full"
              />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="送达时间">
              <el-date-picker
                v-model="form.deliver_at"
                type="datetime"
                placeholder="预计送达"
                value-format="YYYY-MM-DD HH:mm:ss"
                class="full"
              />
            </el-form-item>
          </el-col>
        </el-row>

        <!-- 团购 SKU 设置 -->
        <el-form-item label="规格定价">
          <div class="sku-block">
            <div v-if="!form.skus.length" class="sku-empty">请先选择商品，将自动带出其规格列表</div>
            <el-table v-else :data="form.skus" border size="small" class="sku-table">
              <el-table-column prop="spec_name" label="规格" min-width="120" show-overflow-tooltip />
              <el-table-column label="市场价" width="100" align="center">
                <template #default="{ row }">
                  <span class="market">¥ {{ row.market_price }}</span>
                </template>
              </el-table-column>
              <el-table-column label="团购价(≤市场价)" width="160" align="center">
                <template #default="{ row }">
                  <el-input-number
                    v-model="row.group_price"
                    :min="0"
                    :max="row.market_price"
                    :precision="2"
                    :step="1"
                    :disabled="isActiveEdit"
                    controls-position="right"
                    class="full"
                  />
                </template>
              </el-table-column>
              <el-table-column label="库存" width="130" align="center">
                <template #default="{ row }">
                  <el-input-number v-model="row.stock" :min="0" :step="1" controls-position="right" class="full" />
                </template>
              </el-table-column>
              <el-table-column label="限购/人" width="120" align="center">
                <template #default="{ row }">
                  <el-input-number
                    v-model="row.limit_per_user"
                    :min="0"
                    :step="1"
                    :disabled="isActiveEdit"
                    controls-position="right"
                    class="full"
                  />
                </template>
              </el-table-column>
              <el-table-column v-if="dialogMode === 'edit'" prop="sold" label="已售" width="70" align="center" />
            </el-table>
            <div class="sku-hint">提示：限购填 0 表示不限购；团购价不得高于对应市场价。</div>
          </div>
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">
          {{ dialogMode === 'create' ? '创建草稿' : '保存' }}
        </el-button>
      </template>
    </el-dialog>

    <!-- 详情弹窗 -->
    <el-dialog v-model="detailVisible" title="团购详情" width="760px" top="6vh" destroy-on-close>
      <div v-loading="detailLoading">
        <template v-if="detail">
          <div class="detail-head">
            <el-image
              :src="detail.cover"
              fit="cover"
              :preview-src-list="detail.cover ? [detail.cover] : []"
              preview-teleported
              class="detail-cover"
            >
              <template #error>
                <div class="detail-cover detail-cover--ph"><el-icon><IconPicture /></el-icon></div>
              </template>
            </el-image>
            <div class="detail-meta">
              <div class="detail-title">{{ detail.title }}</div>
              <div class="detail-tags">
                <el-tag :type="statusInfo(detail.status).type" effect="light">{{ statusInfo(detail.status).label }}</el-tag>
                <el-tag :type="launcherInfo(detail.launcher_type).type" effect="plain">{{ launcherInfo(detail.launcher_type).label }}发起</el-tag>
              </div>
            </div>
          </div>

          <el-descriptions :column="2" border size="small" class="detail-desc">
            <el-descriptions-item label="关联商品">{{ detail.product?.name || '-' }}</el-descriptions-item>
            <el-descriptions-item label="所属卖家">{{ detail.seller?.name || '-' }}</el-descriptions-item>
            <el-descriptions-item label="成团人数">{{ detail.min_count ?? 0 }}</el-descriptions-item>
            <el-descriptions-item label="已售件数">{{ detail.sold ?? 0 }}</el-descriptions-item>
            <el-descriptions-item label="支持自提">{{ detail.allow_pickup ? '是' : '否' }}</el-descriptions-item>
            <el-descriptions-item label="支持配送">{{ detail.allow_delivery ? '是' : '否' }}</el-descriptions-item>
            <el-descriptions-item label="开始时间">{{ fmtDateTime(detail.start_at) }}</el-descriptions-item>
            <el-descriptions-item label="结束时间">{{ fmtDateTime(detail.end_at) }}</el-descriptions-item>
            <el-descriptions-item label="送达时间">{{ fmtDateTime(detail.deliver_at) }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ fmtDateTime(detail.created_at) }}</el-descriptions-item>
          </el-descriptions>

          <div class="detail-sku-title">规格定价（{{ (detail.skus || []).length }}）</div>
          <el-table :data="detail.skus || []" border size="small">
            <el-table-column prop="spec_name" label="规格" min-width="120" />
            <el-table-column label="团购价" width="110" align="center">
              <template #default="{ row }"><span class="cell-price">¥ {{ row.group_price }}</span></template>
            </el-table-column>
            <el-table-column prop="stock" label="库存" width="90" align="center" />
            <el-table-column prop="sold" label="已售" width="90" align="center" />
            <el-table-column label="限购/人" width="90" align="center">
              <template #default="{ row }">{{ row.limit_per_user > 0 ? row.limit_per_user : '不限' }}</template>
            </el-table-column>
          </el-table>
        </template>
      </div>
      <template #footer>
        <el-button type="primary" @click="detailVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.stat-row {
  row-gap: 16px;
}
.card {
  border-radius: 12px;
}
.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 16px;
}
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.f-item {
  width: 180px;
}
.table {
  width: 100%;
}
.thumb {
  width: 46px;
  height: 46px;
  border-radius: 8px;
  display: block;
}
.thumb--ph {
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f0f2f5;
  color: #c0c4cc;
}
.cell-name {
  font-weight: 600;
  color: #1f2d3d;
}
.cell-launcher {
  margin-top: 4px;
}
.cell-time {
  color: #909399;
  font-size: 13px;
}
.cell-price {
  color: #f5455c;
  font-weight: 600;
}
.pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

/* 弹窗 */
.edit-tip {
  margin-bottom: 14px;
}
.form .full {
  width: 100%;
}
.cover-block {
  display: flex;
  gap: 12px;
  width: 100%;
  align-items: flex-start;
}
.cover-thumb {
  width: 72px;
  height: 72px;
  border-radius: 8px;
  border: 1px solid #ebeef5;
  display: block;
  flex: 0 0 72px;
}
.cover-thumb--ph {
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f0f2f5;
  color: #c0c4cc;
}
.cover-input {
  flex: 1;
  display: flex;
  gap: 8px;
}
.sku-block {
  width: 100%;
}
.sku-table {
  width: 100%;
}
.sku-empty {
  color: #c0c4cc;
  font-size: 13px;
  padding: 10px 0;
}
.sku-hint {
  margin-top: 8px;
  font-size: 12px;
  color: #909399;
}
.market {
  color: #909399;
}

/* 详情 */
.detail-head {
  display: flex;
  gap: 16px;
  margin-bottom: 16px;
  align-items: center;
}
.detail-cover {
  width: 88px;
  height: 88px;
  border-radius: 10px;
  display: block;
  flex: 0 0 88px;
}
.detail-cover--ph {
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f0f2f5;
  color: #c0c4cc;
}
.detail-title {
  font-size: 18px;
  font-weight: 700;
  color: #1f2d3d;
  margin-bottom: 8px;
}
.detail-tags {
  display: flex;
  gap: 8px;
}
.detail-desc {
  margin-bottom: 16px;
}
.detail-sku-title {
  font-weight: 600;
  margin-bottom: 10px;
  color: #1f2d3d;
}
</style>
