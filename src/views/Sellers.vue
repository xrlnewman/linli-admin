<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import dayjs from 'dayjs'
import { sellerApi } from '@/api'
import StatCard from '@/components/StatCard.vue'

// ============ 类型映射 ============
const TYPE_OPTIONS = [
  { value: 'platform', label: '平台自营' },
  { value: 'merchant', label: '入驻商家' },
  { value: 'leader', label: '团长卖家' },
]
const TYPE_MAP = {
  platform: { label: '平台自营', tag: 'success' },
  merchant: { label: '入驻商家', tag: 'primary' },
  leader: { label: '团长卖家', tag: 'warning' },
}
function typeLabel(t) {
  return TYPE_MAP[t]?.label || t || '-'
}
function typeTag(t) {
  return TYPE_MAP[t]?.tag || 'info'
}

// ============ 列表 / 筛选 / 分页 ============
const loading = ref(false)
const rows = ref([])
const total = ref(0)
const filters = reactive({ type: '', keyword: '' })
const page = reactive({ page: 1, per_page: 10 })

async function load() {
  loading.value = true
  try {
    const data = await sellerApi.list({
      type: filters.type || undefined,
      keyword: filters.keyword || undefined,
      page: page.page,
      per_page: page.per_page,
    })
    // 信封已拆：分页返回 { list,total,page,per_page,last_page }
    rows.value = data?.list || []
    total.value = data?.total || 0
  } catch {
    rows.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

function onSearch() {
  page.page = 1
  load()
}
function onReset() {
  filters.type = ''
  filters.keyword = ''
  page.page = 1
  load()
}
function onPageChange(p) {
  page.page = p
  load()
}
function onSizeChange(s) {
  page.per_page = s
  page.page = 1
  load()
}

// ============ 统计卡片 ============
// 统计基于「当前已加载的全部卖家」，独立拉一次不分页的数据用于汇总
const allSellers = ref([])
async function loadStats() {
  try {
    const data = await sellerApi.list({ per_page: 999 })
    allSellers.value = data?.list || []
  } catch {
    allSellers.value = []
  }
}
const stats = computed(() => {
  const all = allSellers.value
  return {
    total: all.length,
    platform: all.filter((s) => s.type === 'platform').length,
    merchant: all.filter((s) => s.type === 'merchant').length,
    leader: all.filter((s) => s.type === 'leader').length,
  }
})

// ============ 新增 / 编辑 弹窗 ============
const dialog = reactive({ visible: false, mode: 'create', submitting: false })
const formRef = ref()
const form = reactive({
  id: null,
  type: 'merchant',
  name: '',
  contact_phone: '',
  commission_rate: 0,
  user_id: null,
  description: '',
  status: 1,
})
// type=merchant/leader 时才允许绑定团长/商户用户
const canBindUser = computed(
  () => form.type === 'merchant' || form.type === 'leader',
)

const rules = {
  type: [{ required: true, message: '请选择卖家类型', trigger: 'change' }],
  name: [
    { required: true, message: '请输入卖家名称', trigger: 'blur' },
    { max: 100, message: '名称最长 100 个字符', trigger: 'blur' },
  ],
  contact_phone: [
    {
      pattern: /^1[3-9]\d{9}$/,
      message: '请输入正确的手机号',
      trigger: 'blur',
    },
  ],
  commission_rate: [
    {
      type: 'number',
      min: 0,
      max: 100,
      message: '抽佣率需在 0 ~ 100 之间',
      trigger: 'blur',
    },
  ],
}

function resetForm() {
  form.id = null
  form.type = 'merchant'
  form.name = ''
  form.contact_phone = ''
  form.commission_rate = 0
  form.user_id = null
  form.description = ''
  form.status = 1
}

function openCreate() {
  dialog.mode = 'create'
  resetForm()
  dialog.visible = true
  formRef.value?.clearValidate?.()
}

function openEdit(row) {
  dialog.mode = 'edit'
  form.id = row.id
  form.type = row.type
  form.name = row.name
  form.contact_phone = row.contact_phone || ''
  form.commission_rate = Number(row.commission_rate ?? 0)
  form.user_id = row.user_id ?? null
  form.description = row.description || ''
  form.status = Number(row.status ?? 1)
  dialog.visible = true
  formRef.value?.clearValidate?.()
}

// 切换类型为 platform 时清空 user_id（后端也会强制置空）
function onTypeChange() {
  if (!canBindUser.value) form.user_id = null
}

async function submitForm() {
  if (!formRef.value) return
  await formRef.value.validate(async (valid) => {
    if (!valid) return
    dialog.submitting = true
    const payload = {
      type: form.type,
      name: form.name.trim(),
      contact_phone: form.contact_phone || null,
      commission_rate: Number(form.commission_rate) || 0,
      description: form.description || null,
      status: form.status,
      user_id: canBindUser.value ? form.user_id || null : null,
    }
    try {
      if (dialog.mode === 'create') {
        await sellerApi.create(payload)
        ElMessage.success('卖家已创建')
      } else {
        await sellerApi.update(form.id, payload)
        ElMessage.success('卖家已更新')
      }
      dialog.visible = false
      await Promise.all([load(), loadStats()])
    } catch {
      // 失败由拦截器统一提示（含 422 字段校验）
    } finally {
      dialog.submitting = false
    }
  })
}

// ============ 审核 approve / reject ============
const auditing = ref(0)
async function handleAudit(row, action) {
  const word = action === 'approve' ? '通过' : '驳回'
  try {
    await ElMessageBox.confirm(
      `确定要${word}卖家「${row.name}」的审核吗？`,
      '审核确认',
      { confirmButtonText: word, cancelButtonText: '取消', type: 'warning' },
    )
  } catch {
    return
  }
  auditing.value = row.id
  try {
    await sellerApi.audit(row.id, { action })
    ElMessage.success(`已${word}`)
    await Promise.all([load(), loadStats()])
  } catch {
    // 拦截器提示
  } finally {
    auditing.value = 0
  }
}

// ============ 启停切换 ============
const toggling = ref(0)
async function handleToggle(row) {
  const word = Number(row.status) === 1 ? '停用' : '启用'
  try {
    await ElMessageBox.confirm(
      `确定要${word}卖家「${row.name}」吗？`,
      '状态切换',
      { confirmButtonText: word, cancelButtonText: '取消', type: 'warning' },
    )
  } catch {
    return
  }
  toggling.value = row.id
  try {
    await sellerApi.toggleStatus(row.id)
    ElMessage.success('状态已切换')
    await Promise.all([load(), loadStats()])
  } catch {
    // 拦截器提示
  } finally {
    toggling.value = 0
  }
}

// ============ 删除 ============
async function handleDelete(row) {
  try {
    await ElMessageBox.confirm(
      `删除后不可恢复，确定删除卖家「${row.name}」吗？`,
      '删除确认',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'error' },
    )
  } catch {
    return
  }
  try {
    await sellerApi.remove(row.id)
    ElMessage.success('卖家已删除')
    // 删除后当前页可能为空，回退一页
    if (rows.value.length === 1 && page.page > 1) page.page -= 1
    await Promise.all([load(), loadStats()])
  } catch {
    // 拦截器提示
  }
}

// ============ 工具 ============
function fmtDate(v) {
  return v ? dayjs(v).format('YYYY-MM-DD HH:mm') : '-'
}
function fmtMoney(v) {
  const n = Number(v ?? 0)
  return '¥' + n.toFixed(2)
}

onMounted(() => {
  load()
  loadStats()
})
</script>

<template>
  <div class="page">
    <!-- 统计卡片 -->
    <el-row :gutter="16" class="page__stats">
      <el-col :xs="12" :sm="12" :lg="6">
        <StatCard
          label="卖家总数"
          :value="stats.total"
          icon="Shop"
          theme="primary"
          sub="平台全部卖家"
        />
      </el-col>
      <el-col :xs="12" :sm="12" :lg="6">
        <StatCard
          label="平台自营"
          :value="stats.platform"
          icon="OfficeBuilding"
          theme="success"
          sub="平台直营卖家"
        />
      </el-col>
      <el-col :xs="12" :sm="12" :lg="6">
        <StatCard
          label="入驻商家"
          :value="stats.merchant"
          icon="Goods"
          theme="warning"
          sub="第三方商家"
        />
      </el-col>
      <el-col :xs="12" :sm="12" :lg="6">
        <StatCard
          label="团长卖家"
          :value="stats.leader"
          icon="UserFilled"
          theme="info"
          sub="团长自营卖家"
        />
      </el-col>
    </el-row>

    <!-- 主体卡片 -->
    <el-card shadow="never" class="page__card">
      <!-- 工具栏 -->
      <div class="toolbar">
        <div class="toolbar__filters">
          <el-select
            v-model="filters.type"
            placeholder="全部类型"
            clearable
            style="width: 150px"
            @change="onSearch"
          >
            <el-option
              v-for="o in TYPE_OPTIONS"
              :key="o.value"
              :label="o.label"
              :value="o.value"
            />
          </el-select>
          <el-input
            v-model="filters.keyword"
            placeholder="搜索名称 / 联系电话"
            clearable
            style="width: 240px"
            @keyup.enter="onSearch"
            @clear="onSearch"
          >
            <template #prefix>
              <el-icon><Search /></el-icon>
            </template>
          </el-input>
          <el-button type="primary" @click="onSearch">
            <el-icon><Search /></el-icon>查询
          </el-button>
          <el-button @click="onReset">
            <el-icon><Refresh /></el-icon>重置
          </el-button>
        </div>
        <el-button type="primary" @click="openCreate">
          <el-icon><Plus /></el-icon>新增卖家
        </el-button>
      </div>

      <!-- 表格 -->
      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        style="width: 100%"
        :header-cell-style="{ background: '#f7f9fc', color: '#5a6677' }"
      >
        <el-table-column prop="id" label="编码" width="80" align="center" />
        <el-table-column label="名称" min-width="220">
          <template #default="{ row }">
            <div class="cell-name">
              <el-avatar
                :size="36"
                :src="row.logo || undefined"
                shape="square"
                class="cell-name__logo"
              >
                {{ (row.name || '?').slice(0, 1) }}
              </el-avatar>
              <div class="cell-name__text">
                <div class="cell-name__title">{{ row.name }}</div>
                <div v-if="row.user" class="cell-name__sub">
                  绑定用户：{{ row.user.nickname }}（{{ row.user.phone }}）
                </div>
                <div v-else-if="row.description" class="cell-name__sub">
                  {{ row.description }}
                </div>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="类型" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="typeTag(row.type)" effect="light">
              {{ typeLabel(row.type) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column
          prop="contact_phone"
          label="联系电话"
          width="140"
          align="center"
        >
          <template #default="{ row }">{{ row.contact_phone || '-' }}</template>
        </el-table-column>
        <el-table-column label="抽佣率" width="100" align="center">
          <template #default="{ row }">
            {{ Number(row.commission_rate ?? 0).toFixed(2) }}%
          </template>
        </el-table-column>
        <el-table-column label="余额" width="120" align="right">
          <template #default="{ row }">
            <span class="cell-money">{{ fmtMoney(row.balance) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="Number(row.status) === 1 ? 'success' : 'info'" effect="dark">
              {{ Number(row.status) === 1 ? '正常' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="160" align="center">
          <template #default="{ row }">
            <span class="cell-date">{{ fmtDate(row.created_at) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="280" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button
              link
              type="success"
              :loading="auditing === row.id"
              @click="handleAudit(row, 'approve')"
              >通过</el-button
            >
            <el-button
              link
              type="warning"
              :loading="auditing === row.id"
              @click="handleAudit(row, 'reject')"
              >驳回</el-button
            >
            <el-button
              link
              :type="Number(row.status) === 1 ? 'info' : 'success'"
              :loading="toggling === row.id"
              @click="handleToggle(row)"
              >{{ Number(row.status) === 1 ? '停用' : '启用' }}</el-button
            >
            <el-button link type="danger" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无卖家数据" :image-size="100" />
        </template>
      </el-table>

      <!-- 分页 -->
      <div class="pager">
        <el-pagination
          background
          layout="total, sizes, prev, pager, next, jumper"
          :total="total"
          :current-page="page.page"
          :page-size="page.per_page"
          :page-sizes="[10, 20, 50]"
          @current-change="onPageChange"
          @size-change="onSizeChange"
        />
      </div>
    </el-card>

    <!-- 新增 / 编辑 弹窗 -->
    <el-dialog
      v-model="dialog.visible"
      :title="dialog.mode === 'create' ? '新增卖家' : '编辑卖家'"
      width="560px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="92px"
        label-position="right"
      >
        <el-form-item label="卖家类型" prop="type">
          <el-radio-group v-model="form.type" @change="onTypeChange">
            <el-radio-button
              v-for="o in TYPE_OPTIONS"
              :key="o.value"
              :value="o.value"
              >{{ o.label }}</el-radio-button
            >
          </el-radio-group>
        </el-form-item>
        <el-form-item label="卖家名称" prop="name">
          <el-input v-model="form.name" placeholder="请输入卖家名称" maxlength="100" />
        </el-form-item>
        <el-form-item label="联系电话" prop="contact_phone">
          <el-input
            v-model="form.contact_phone"
            placeholder="请输入联系手机号"
            maxlength="20"
          />
        </el-form-item>
        <el-form-item label="抽佣率" prop="commission_rate">
          <el-input-number
            v-model="form.commission_rate"
            :min="0"
            :max="100"
            :precision="2"
            :step="0.5"
            controls-position="right"
            style="width: 180px"
          />
          <span class="form-suffix">%</span>
        </el-form-item>
        <el-form-item v-if="canBindUser" label="绑定用户">
          <el-input-number
            v-model="form.user_id"
            :min="1"
            :precision="0"
            :controls="false"
            placeholder="关联用户ID（选填）"
            style="width: 180px"
          />
          <span class="form-tip">
            填写已存在的用户 ID（团长 / 商户账号），留空则不绑定
          </span>
        </el-form-item>
        <el-form-item label="卖家简介">
          <el-input
            v-model="form.description"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="请输入卖家简介（选填）"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-switch
            v-model="form.status"
            :active-value="1"
            :inactive-value="0"
            active-text="正常"
            inactive-text="停用"
            inline-prompt
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialog.visible = false">取消</el-button>
        <el-button type="primary" :loading="dialog.submitting" @click="submitForm">
          确定
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.page__stats {
  margin-bottom: 4px;
}
.page__stats .el-col {
  margin-bottom: 16px;
}
.page__card {
  border-radius: 12px;
}
.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 16px;
}
.toolbar__filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}
.cell-name {
  display: flex;
  align-items: center;
  gap: 10px;
}
.cell-name__logo {
  flex: 0 0 36px;
  background: linear-gradient(135deg, #4f8cff, #3366ff);
  color: #fff;
  font-weight: 600;
}
.cell-name__text {
  min-width: 0;
}
.cell-name__title {
  font-weight: 600;
  color: #1f2d3d;
}
.cell-name__sub {
  font-size: 12px;
  color: #909399;
  margin-top: 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 260px;
}
.cell-money {
  font-weight: 600;
  color: #f5455c;
}
.cell-date {
  color: #909399;
  font-size: 13px;
}
.pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 18px;
}
.form-suffix {
  margin-left: 8px;
  color: #909399;
}
.form-tip {
  margin-left: 10px;
  font-size: 12px;
  color: #c0c4cc;
}
</style>
