<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Search, Refresh, Picture as IconPicture } from '@element-plus/icons-vue'
import dayjs from 'dayjs'
import { productApi, sellerApi, categoryApi } from '@/api'
import StatCard from '@/components/StatCard.vue'

// ============ 列表状态 ============
const loading = ref(false)
const rows = ref([])
const total = ref(0)
const sellers = ref([])
const categories = ref([])

const query = reactive({
  keyword: '',
  seller_id: null,
  category_id: null,
  status: null,
  page: 1,
  per_page: 10,
})

// 统计卡片：商品总数 / 上架 / 下架 / 卖家数。
// 列表接口只返回当前页，故各项统计单独按筛选条件请求 total（per_page=1 省流量）。
const stats = reactive({ total: 0, onSale: 0, offSale: 0, sellers: 0 })

function fmtDateTime(v) {
  return v ? dayjs(v).format('YYYY-MM-DD HH:mm') : '-'
}

async function loadStats() {
  try {
    const [all, on, off] = await Promise.all([
      productApi.list({ page: 1, per_page: 1 }),
      productApi.list({ page: 1, per_page: 1, status: 1 }),
      productApi.list({ page: 1, per_page: 1, status: 0 }),
    ])
    stats.total = all?.total ?? 0
    stats.onSale = on?.total ?? 0
    stats.offSale = off?.total ?? 0
    stats.sellers = sellers.value.length
  } catch {
    // 失败已全局弹窗
  }
}

async function loadSellers() {
  try {
    const res = await sellerApi.list({ per_page: 200 })
    sellers.value = res?.list || []
    stats.sellers = sellers.value.length
  } catch {
    sellers.value = []
  }
}

async function loadCategories() {
  try {
    const res = await categoryApi.list()
    // 分类接口返回扁平数组（带 children），拍平成可选项
    const flat = []
    const walk = (arr) => {
      ;(arr || []).forEach((c) => {
        flat.push({ id: c.id, name: c.name, icon: c.icon })
        if (c.children?.length) walk(c.children)
      })
    }
    walk(Array.isArray(res) ? res : res?.list || [])
    categories.value = flat
  } catch {
    categories.value = []
  }
}

async function loadList() {
  loading.value = true
  try {
    const params = {
      page: query.page,
      per_page: query.per_page,
    }
    if (query.keyword) params.keyword = query.keyword
    if (query.seller_id) params.seller_id = query.seller_id
    if (query.category_id) params.category_id = query.category_id
    if (query.status !== null && query.status !== '') params.status = query.status
    const res = await productApi.list(params)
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
  query.seller_id = null
  query.category_id = null
  query.status = null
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

// ============ 新增 / 编辑弹窗 ============
const dialogVisible = ref(false)
const dialogMode = ref('create') // create | edit
const submitting = ref(false)
const formRef = ref(null)

const emptySku = () => ({ id: null, spec_name: '', market_price: null, stock: 0, image: '' })

const form = reactive({
  id: null,
  seller_id: null,
  category_id: null,
  name: '',
  unit: '',
  images: [],
  description: '',
  sort: 0,
  status: 1,
  skus: [emptySku()],
})

// 单张图片 URL 的临时输入
const imageInput = ref('')

const rules = {
  seller_id: [{ required: true, message: '请选择卖家', trigger: 'change' }],
  category_id: [{ required: true, message: '请选择分类', trigger: 'change' }],
  name: [{ required: true, message: '请输入商品名称', trigger: 'blur' }],
  unit: [{ required: true, message: '请输入单位', trigger: 'blur' }],
}

const dialogTitle = computed(() => (dialogMode.value === 'create' ? '新增商品' : '编辑商品'))

function resetForm() {
  form.id = null
  form.seller_id = null
  form.category_id = null
  form.name = ''
  form.unit = ''
  form.images = []
  form.description = ''
  form.sort = 0
  form.status = 1
  form.skus = [emptySku()]
  imageInput.value = ''
  formRef.value?.clearValidate?.()
}

function openCreate() {
  dialogMode.value = 'create'
  resetForm()
  dialogVisible.value = true
}

async function openEdit(row) {
  dialogMode.value = 'edit'
  resetForm()
  dialogVisible.value = true
  // 拉详情拿完整 skus
  try {
    const d = await productApi.show(row.id)
    form.id = d.id
    form.seller_id = d.seller_id
    form.category_id = d.category_id
    form.name = d.name
    form.unit = d.unit
    form.images = Array.isArray(d.images) ? [...d.images] : []
    form.description = d.description || ''
    form.sort = d.sort ?? 0
    form.status = d.status
    form.skus = (d.skus || []).map((s) => ({
      id: s.id,
      spec_name: s.spec_name,
      market_price: s.market_price != null ? Number(s.market_price) : null,
      stock: s.stock ?? 0,
      image: s.image || '',
    }))
    if (!form.skus.length) form.skus = [emptySku()]
  } catch {
    dialogVisible.value = false
  }
}

// ----- 图片列表增删 -----
function addImage() {
  const url = imageInput.value.trim()
  if (!url) {
    ElMessage.warning('请输入图片 URL')
    return
  }
  form.images.push(url)
  imageInput.value = ''
}
function fillSampleImage() {
  // 用 picsum 占位图，seed 随机，方便快速填充
  const seed = 'linli' + Math.floor(Math.random() * 100000)
  imageInput.value = `https://picsum.photos/seed/${seed}/400/400`
}
function removeImage(idx) {
  form.images.splice(idx, 1)
}

// ----- SKU 子表格增删 -----
function addSku() {
  form.skus.push(emptySku())
}
function removeSku(idx) {
  if (form.skus.length <= 1) {
    ElMessage.warning('至少保留 1 个规格')
    return
  }
  form.skus.splice(idx, 1)
}
function fillSkuImage(sku) {
  const seed = 'linli' + Math.floor(Math.random() * 100000)
  sku.image = `https://picsum.photos/seed/${seed}/400/400`
}

// 校验 SKU 子表格
function validateSkus() {
  if (!form.skus.length) {
    ElMessage.warning('至少添加 1 个规格')
    return false
  }
  for (let i = 0; i < form.skus.length; i++) {
    const s = form.skus[i]
    if (!s.spec_name || !s.spec_name.trim()) {
      ElMessage.warning(`第 ${i + 1} 行规格名不能为空`)
      return false
    }
    if (s.market_price == null || Number(s.market_price) <= 0) {
      ElMessage.warning(`第 ${i + 1} 行市场价需大于 0`)
      return false
    }
    if (s.stock == null || Number(s.stock) < 0) {
      ElMessage.warning(`第 ${i + 1} 行库存不能为负`)
      return false
    }
  }
  return true
}

async function handleSubmit() {
  // 先跑表单字段校验
  const ok = await formRef.value.validate().catch(() => false)
  if (!ok) return
  if (!form.images.length) {
    ElMessage.warning('请至少添加 1 张商品图片')
    return
  }
  if (!validateSkus()) return

  const payload = {
    seller_id: form.seller_id,
    category_id: form.category_id,
    name: form.name.trim(),
    unit: form.unit.trim(),
    images: form.images,
    description: form.description,
    sort: Number(form.sort) || 0,
    status: form.status,
    skus: form.skus.map((s) => ({
      spec_name: s.spec_name.trim(),
      market_price: Number(s.market_price),
      stock: Number(s.stock) || 0,
      image: s.image || '',
    })),
  }

  submitting.value = true
  try {
    if (dialogMode.value === 'create') {
      await productApi.create(payload)
      ElMessage.success('新增成功')
    } else {
      await productApi.update(form.id, payload)
      ElMessage.success('保存成功')
    }
    dialogVisible.value = false
    loadList()
    loadStats()
  } catch {
    // 失败已全局弹窗
  } finally {
    submitting.value = false
  }
}

// ============ 上下架 / 删除 ============
async function toggleStatus(row) {
  const action = row.status === 1 ? '下架' : '上架'
  try {
    await ElMessageBox.confirm(`确定${action}「${row.name}」吗？`, '提示', {
      type: 'warning',
      confirmButtonText: action,
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  try {
    await productApi.toggleStatus(row.id)
    ElMessage.success(`已${action}`)
    loadList()
    loadStats()
  } catch {
    // ignore
  }
}

async function handleDelete(row) {
  try {
    await ElMessageBox.confirm(
      `确定删除商品「${row.name}」吗？该操作会同时删除其规格，且不可恢复。`,
      '删除确认',
      { type: 'error', confirmButtonText: '删除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  try {
    await productApi.remove(row.id)
    ElMessage.success('已删除')
    // 删除后若当前页空了，回退一页
    if (rows.value.length === 1 && query.page > 1) query.page -= 1
    loadList()
    loadStats()
  } catch {
    // ignore
  }
}

onMounted(async () => {
  await Promise.all([loadSellers(), loadCategories()])
  loadList()
  loadStats()
})
</script>

<template>
  <div class="page">
    <!-- 统计卡片 -->
    <el-row :gutter="16" class="stat-row">
      <el-col :xs="12" :sm="12" :md="6">
        <StatCard label="商品总数" :value="stats.total" icon="Goods" theme="primary" sub="平台在售商品" />
      </el-col>
      <el-col :xs="12" :sm="12" :md="6">
        <StatCard label="已上架" :value="stats.onSale" icon="SuccessFilled" theme="success" sub="status = 上架" />
      </el-col>
      <el-col :xs="12" :sm="12" :md="6">
        <StatCard label="已下架" :value="stats.offSale" icon="RemoveFilled" theme="info" sub="status = 下架" />
      </el-col>
      <el-col :xs="12" :sm="12" :md="6">
        <StatCard label="卖家数" :value="stats.sellers" icon="Shop" theme="warning" sub="可选卖家" />
      </el-col>
    </el-row>

    <!-- 筛选 + 操作 -->
    <el-card shadow="never" class="card">
      <div class="toolbar">
        <div class="filters">
          <el-input
            v-model="query.keyword"
            placeholder="搜索商品名称"
            clearable
            class="f-item"
            :prefix-icon="Search"
            @keyup.enter="handleSearch"
            @clear="handleSearch"
          />
          <el-select
            v-model="query.seller_id"
            placeholder="全部卖家"
            clearable
            class="f-item"
            @change="handleSearch"
          >
            <el-option v-for="s in sellers" :key="s.id" :label="s.name" :value="s.id" />
          </el-select>
          <el-select
            v-model="query.category_id"
            placeholder="全部分类"
            clearable
            class="f-item"
            @change="handleSearch"
          >
            <el-option
              v-for="c in categories"
              :key="c.id"
              :label="(c.icon ? c.icon + ' ' : '') + c.name"
              :value="c.id"
            />
          </el-select>
          <el-select
            v-model="query.status"
            placeholder="全部状态"
            clearable
            class="f-item f-status"
            @change="handleSearch"
          >
            <el-option label="上架" :value="1" />
            <el-option label="下架" :value="0" />
          </el-select>
          <el-button :icon="Search" type="primary" @click="handleSearch">查询</el-button>
          <el-button :icon="Refresh" @click="handleReset">重置</el-button>
        </div>
        <el-button type="primary" :icon="Plus" @click="openCreate">新增商品</el-button>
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
        <el-table-column label="图片" width="80" align="center">
          <template #default="{ row }">
            <el-image
              :src="row.images && row.images[0]"
              :preview-src-list="row.images || []"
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
        <el-table-column prop="name" label="商品名称" min-width="160" show-overflow-tooltip>
          <template #default="{ row }">
            <div class="cell-name">{{ row.name }}</div>
            <div class="cell-sub">单位：{{ row.unit || '-' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="卖家" min-width="120" show-overflow-tooltip>
          <template #default="{ row }">{{ row.seller?.name || '-' }}</template>
        </el-table-column>
        <el-table-column label="分类" min-width="100" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.category" effect="plain" size="small">{{ row.category.name }}</el-tag>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="规格 / 最低价" min-width="130" align="center">
          <template #default="{ row }">
            <div>{{ row.skus_count ?? 0 }} 个规格</div>
            <div class="cell-price">¥ {{ row.min_price ?? '-' }}</div>
          </template>
        </el-table-column>
        <el-table-column prop="sales" label="销量" width="80" align="center" sortable />
        <el-table-column prop="sort" label="排序" width="70" align="center" />
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="row.status === 1 ? 'success' : 'info'" effect="light">
              {{ row.status === 1 ? '上架' : '下架' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" min-width="140" align="center">
          <template #default="{ row }">
            <span class="cell-time">{{ fmtDateTime(row.created_at) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="220" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="openEdit(row)">编辑</el-button>
            <el-button
              link
              :type="row.status === 1 ? 'warning' : 'success'"
              size="small"
              @click="toggleStatus(row)"
            >
              {{ row.status === 1 ? '下架' : '上架' }}
            </el-button>
            <el-button link type="danger" size="small" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>

        <template #empty>
          <el-empty description="暂无商品数据" :image-size="110" />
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
      width="860px"
      top="6vh"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="84px" class="form">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="卖家" prop="seller_id">
              <el-select v-model="form.seller_id" placeholder="请选择卖家" filterable class="full">
                <el-option v-for="s in sellers" :key="s.id" :label="s.name" :value="s.id" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="分类" prop="category_id">
              <el-select v-model="form.category_id" placeholder="请选择分类" filterable class="full">
                <el-option
                  v-for="c in categories"
                  :key="c.id"
                  :label="(c.icon ? c.icon + ' ' : '') + c.name"
                  :value="c.id"
                />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>

        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="商品名称" prop="name">
              <el-input v-model="form.name" placeholder="请输入商品名称" maxlength="50" show-word-limit />
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="单位" prop="unit">
              <el-input v-model="form.unit" placeholder="如 斤/袋/个" maxlength="10" />
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="排序">
              <el-input-number v-model="form.sort" :min="0" :max="9999" controls-position="right" class="full" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item label="状态">
          <el-switch v-model="form.status" :active-value="1" :inactive-value="0" active-text="上架" inactive-text="下架" inline-prompt />
        </el-form-item>

        <!-- 图片列表 -->
        <el-form-item label="商品图片">
          <div class="img-block">
            <div class="img-list">
              <div v-for="(img, idx) in form.images" :key="idx" class="img-item">
                <el-image :src="img" fit="cover" :preview-src-list="form.images" :initial-index="idx" preview-teleported class="img-thumb">
                  <template #error>
                    <div class="img-thumb img-thumb--ph"><el-icon><IconPicture /></el-icon></div>
                  </template>
                </el-image>
                <el-icon class="img-del" @click="removeImage(idx)"><CircleCloseFilled /></el-icon>
              </div>
              <div v-if="!form.images.length" class="img-empty">暂无图片，请在下方添加（建议用 picsum 占位图）</div>
            </div>
            <div class="img-add">
              <el-input v-model="imageInput" placeholder="粘贴图片 URL，如 https://picsum.photos/seed/xxx/400/400" class="img-input" @keyup.enter="addImage" />
              <el-button @click="fillSampleImage">示例图</el-button>
              <el-button type="primary" :icon="Plus" @click="addImage">添加</el-button>
            </div>
          </div>
        </el-form-item>

        <el-form-item label="商品描述">
          <el-input v-model="form.description" type="textarea" :rows="3" maxlength="255" show-word-limit placeholder="请输入商品描述" />
        </el-form-item>

        <!-- 多 SKU 子表格 -->
        <el-form-item label="商品规格">
          <div class="sku-block">
            <el-table :data="form.skus" border size="small" class="sku-table">
              <el-table-column type="index" label="#" width="46" align="center" />
              <el-table-column label="规格名" min-width="150">
                <template #default="{ row }">
                  <el-input v-model="row.spec_name" placeholder="如 5斤装" maxlength="30" />
                </template>
              </el-table-column>
              <el-table-column label="市场价(元)" width="150" align="center">
                <template #default="{ row }">
                  <el-input-number v-model="row.market_price" :min="0" :precision="2" :step="1" controls-position="right" class="full" />
                </template>
              </el-table-column>
              <el-table-column label="库存" width="140" align="center">
                <template #default="{ row }">
                  <el-input-number v-model="row.stock" :min="0" :step="1" controls-position="right" class="full" />
                </template>
              </el-table-column>
              <el-table-column label="规格图" min-width="180">
                <template #default="{ row }">
                  <div class="sku-img-cell">
                    <el-input v-model="row.image" placeholder="图片 URL（可选）" />
                    <el-button size="small" @click="fillSkuImage(row)">示例</el-button>
                  </div>
                </template>
              </el-table-column>
              <el-table-column label="操作" width="70" align="center">
                <template #default="{ $index }">
                  <el-button link type="danger" size="small" @click="removeSku($index)">删除</el-button>
                </template>
              </el-table-column>
            </el-table>
            <el-button class="sku-add" :icon="Plus" plain type="primary" size="small" @click="addSku">添加规格</el-button>
          </div>
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">
          {{ dialogMode === 'create' ? '创建' : '保存' }}
        </el-button>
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
.f-status {
  width: 130px;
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
.cell-sub {
  font-size: 12px;
  color: #909399;
  margin-top: 2px;
}
.cell-price {
  color: #f5455c;
  font-weight: 600;
}
.cell-time {
  color: #909399;
  font-size: 13px;
}
.pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

/* 弹窗 */
.form .full {
  width: 100%;
}
.img-block {
  width: 100%;
}
.img-list {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 10px;
}
.img-item {
  position: relative;
}
.img-thumb {
  width: 72px;
  height: 72px;
  border-radius: 8px;
  border: 1px solid #ebeef5;
  display: block;
}
.img-thumb--ph {
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f0f2f5;
  color: #c0c4cc;
}
.img-del {
  position: absolute;
  top: -8px;
  right: -8px;
  font-size: 18px;
  color: #f5455c;
  background: #fff;
  border-radius: 50%;
  cursor: pointer;
}
.img-empty {
  color: #c0c4cc;
  font-size: 13px;
  line-height: 72px;
}
.img-add {
  display: flex;
  gap: 8px;
}
.img-input {
  flex: 1;
}
.sku-block {
  width: 100%;
}
.sku-table {
  width: 100%;
}
.sku-img-cell {
  display: flex;
  gap: 6px;
}
.sku-add {
  margin-top: 10px;
}
</style>
