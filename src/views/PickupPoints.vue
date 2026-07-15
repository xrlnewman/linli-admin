<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import dayjs from 'dayjs'
import { pickupApi } from '@/api'
import StatCard from '@/components/StatCard.vue'

// ============ 列表 / 筛选 / 分页 ============
const loading = ref(false)
const rows = ref([])
const total = ref(0)
const filters = reactive({ keyword: '', status: '' })
const page = reactive({ page: 1, per_page: 10 })

const STATUS_OPTIONS = [
  { value: 1, label: '营业中' },
  { value: 0, label: '已关闭' },
]

async function load() {
  loading.value = true
  try {
    const data = await pickupApi.list({
      keyword: filters.keyword || undefined,
      status: filters.status === '' ? undefined : filters.status,
      page: page.page,
      per_page: page.per_page,
    })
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
  filters.keyword = ''
  filters.status = ''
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

// ============ 统计卡片（基于全量） ============
const allPoints = ref([])
async function loadStats() {
  try {
    const data = await pickupApi.list({ per_page: 999 })
    allPoints.value = data?.list || []
  } catch {
    allPoints.value = []
  }
}
const stats = computed(() => {
  const all = allPoints.value
  return {
    total: all.length,
    platform: all.filter((p) => !p.leader_id).length,
    leader: all.filter((p) => !!p.leader_id).length,
    open: all.filter((p) => Number(p.status) === 1).length,
  }
})

// ============ 新增 / 编辑 弹窗 ============
const dialog = reactive({ visible: false, mode: 'create', submitting: false })
const formRef = ref()
const form = reactive({
  id: null,
  name: '',
  contact_name: '',
  contact_phone: '',
  province: '',
  city: '',
  district: '',
  address: '',
  lng: null,
  lat: null,
  commission_rate: 0,
  leader_id: null,
  status: 1,
})

const rules = {
  name: [
    { required: true, message: '请输入自提点名称', trigger: 'blur' },
    { max: 100, message: '名称最长 100 个字符', trigger: 'blur' },
  ],
  address: [
    { required: true, message: '请输入详细地址', trigger: 'blur' },
    { max: 200, message: '地址最长 200 个字符', trigger: 'blur' },
  ],
  contact_phone: [
    { pattern: /^1[3-9]\d{9}$/, message: '请输入正确的手机号', trigger: 'blur' },
  ],
  commission_rate: [
    {
      type: 'number',
      min: 0,
      max: 100,
      message: '佣金率需在 0 ~ 100 之间',
      trigger: 'blur',
    },
  ],
}

function resetForm() {
  form.id = null
  form.name = ''
  form.contact_name = ''
  form.contact_phone = ''
  form.province = ''
  form.city = ''
  form.district = ''
  form.address = ''
  form.lng = null
  form.lat = null
  form.commission_rate = 0
  form.leader_id = null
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
  form.name = row.name
  form.contact_name = row.contact_name || ''
  form.contact_phone = row.contact_phone || ''
  form.province = row.province || ''
  form.city = row.city || ''
  form.district = row.district || ''
  form.address = row.address || ''
  form.lng = row.lng != null ? Number(row.lng) : null
  form.lat = row.lat != null ? Number(row.lat) : null
  form.commission_rate = Number(row.commission_rate ?? 0)
  form.leader_id = row.leader_id ?? null
  form.status = Number(row.status ?? 1)
  dialog.visible = true
  formRef.value?.clearValidate?.()
}

async function submitForm() {
  if (!formRef.value) return
  await formRef.value.validate(async (valid) => {
    if (!valid) return
    dialog.submitting = true
    const payload = {
      name: form.name.trim(),
      contact_name: form.contact_name || null,
      contact_phone: form.contact_phone || null,
      province: form.province || null,
      city: form.city || null,
      district: form.district || null,
      address: form.address.trim(),
      lng: form.lng === null || form.lng === '' ? null : Number(form.lng),
      lat: form.lat === null || form.lat === '' ? null : Number(form.lat),
      commission_rate: Number(form.commission_rate) || 0,
      leader_id: form.leader_id || null,
      status: form.status,
    }
    try {
      if (dialog.mode === 'create') {
        await pickupApi.create(payload)
        ElMessage.success('自提点已创建')
      } else {
        await pickupApi.update(form.id, payload)
        ElMessage.success('自提点已更新')
      }
      dialog.visible = false
      await Promise.all([load(), loadStats()])
    } catch {
      // 失败由拦截器统一提示（含 422 校验、leader_id 不存在等）
    } finally {
      dialog.submitting = false
    }
  })
}

// ============ 启停 ============
const toggling = ref(0)
async function handleToggle(row) {
  const word = Number(row.status) === 1 ? '关闭' : '营业'
  try {
    await ElMessageBox.confirm(
      `确定要将自提点「${row.name}」设为${word}吗？`,
      '状态切换',
      { confirmButtonText: word, cancelButtonText: '取消', type: 'warning' },
    )
  } catch {
    return
  }
  toggling.value = row.id
  try {
    await pickupApi.toggleStatus(row.id)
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
      `删除后不可恢复，确定删除自提点「${row.name}」吗？`,
      '删除确认',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'error' },
    )
  } catch {
    return
  }
  try {
    await pickupApi.remove(row.id)
    ElMessage.success('自提点已删除')
    if (rows.value.length === 1 && page.page > 1) page.page -= 1
    await Promise.all([load(), loadStats()])
  } catch {
    // 拦截器提示
  }
}

// ============ 工具 ============
function fullAddress(row) {
  const region = [row.province, row.city, row.district].filter(Boolean).join('')
  return (region ? region + ' ' : '') + (row.address || '')
}
function fmtDate(v) {
  return v ? dayjs(v).format('YYYY-MM-DD HH:mm') : '-'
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
          label="自提点总数"
          :value="stats.total"
          icon="LocationFilled"
          theme="primary"
          sub="全部自提点"
        />
      </el-col>
      <el-col :xs="12" :sm="12" :lg="6">
        <StatCard
          label="平台自营"
          :value="stats.platform"
          icon="OfficeBuilding"
          theme="success"
          sub="平台直营提货点"
        />
      </el-col>
      <el-col :xs="12" :sm="12" :lg="6">
        <StatCard
          label="团长点"
          :value="stats.leader"
          icon="UserFilled"
          theme="warning"
          sub="团长制提货点"
        />
      </el-col>
      <el-col :xs="12" :sm="12" :lg="6">
        <StatCard
          label="营业中"
          :value="stats.open"
          icon="CircleCheck"
          theme="info"
          sub="状态为营业的点"
        />
      </el-col>
    </el-row>

    <!-- 主体 -->
    <el-card shadow="never" class="page__card">
      <div class="toolbar">
        <div class="toolbar__filters">
          <el-input
            v-model="filters.keyword"
            placeholder="搜索名称 / 联系人 / 电话"
            clearable
            style="width: 240px"
            @keyup.enter="onSearch"
            @clear="onSearch"
          >
            <template #prefix>
              <el-icon><Search /></el-icon>
            </template>
          </el-input>
          <el-select
            v-model="filters.status"
            placeholder="全部状态"
            clearable
            style="width: 140px"
            @change="onSearch"
          >
            <el-option
              v-for="o in STATUS_OPTIONS"
              :key="o.value"
              :label="o.label"
              :value="o.value"
            />
          </el-select>
          <el-button type="primary" @click="onSearch">
            <el-icon><Search /></el-icon>查询
          </el-button>
          <el-button @click="onReset">
            <el-icon><Refresh /></el-icon>重置
          </el-button>
        </div>
        <el-button type="primary" @click="openCreate">
          <el-icon><Plus /></el-icon>新增自提点
        </el-button>
      </div>

      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        style="width: 100%"
        :header-cell-style="{ background: '#f7f9fc', color: '#5a6677' }"
      >
        <el-table-column prop="id" label="编码" width="80" align="center" />
        <el-table-column prop="name" label="名称" min-width="160">
          <template #default="{ row }">
            <span class="cell-title">{{ row.name }}</span>
          </template>
        </el-table-column>
        <el-table-column label="联系人 / 电话" width="170">
          <template #default="{ row }">
            <div>{{ row.contact_name || '-' }}</div>
            <div class="cell-sub">{{ row.contact_phone || '-' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="地址" min-width="240">
          <template #default="{ row }">
            <div class="cell-addr">
              <el-icon class="cell-addr__icon"><Location /></el-icon>
              <span>{{ fullAddress(row) }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="归属" width="150" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.leader_id" type="warning" effect="light">
              团长制
            </el-tag>
            <el-tag v-else type="success" effect="light">平台自营</el-tag>
            <div v-if="row.leader" class="cell-sub cell-sub--center">
              {{ row.leader.nickname }}
            </div>
          </template>
        </el-table-column>
        <el-table-column label="佣金率" width="100" align="center">
          <template #default="{ row }">
            {{ Number(row.commission_rate ?? 0).toFixed(2) }}%
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="Number(row.status) === 1 ? 'success' : 'info'" effect="dark">
              {{ Number(row.status) === 1 ? '营业中' : '已关闭' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="160" align="center">
          <template #default="{ row }">
            <span class="cell-date">{{ fmtDate(row.created_at) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button
              link
              :type="Number(row.status) === 1 ? 'info' : 'success'"
              :loading="toggling === row.id"
              @click="handleToggle(row)"
              >{{ Number(row.status) === 1 ? '关闭' : '营业' }}</el-button
            >
            <el-button link type="danger" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无自提点数据" :image-size="100" />
        </template>
      </el-table>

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
      :title="dialog.mode === 'create' ? '新增自提点' : '编辑自提点'"
      width="620px"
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
        <el-form-item label="名称" prop="name">
          <el-input v-model="form.name" placeholder="请输入自提点名称" maxlength="100" />
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="联系人">
              <el-input
                v-model="form.contact_name"
                placeholder="联系人姓名"
                maxlength="50"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="联系电话" prop="contact_phone">
              <el-input
                v-model="form.contact_phone"
                placeholder="联系手机号"
                maxlength="20"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="省">
              <el-input v-model="form.province" placeholder="省" maxlength="30" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="市" label-width="40px">
              <el-input v-model="form.city" placeholder="市" maxlength="30" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="区/县" label-width="56px">
              <el-input v-model="form.district" placeholder="区/县" maxlength="30" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="详细地址" prop="address">
          <el-input
            v-model="form.address"
            type="textarea"
            :rows="2"
            placeholder="街道门牌等详细地址"
            maxlength="200"
            show-word-limit
          />
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="经度">
              <el-input-number
                v-model="form.lng"
                :precision="6"
                :controls="false"
                :min="-180"
                :max="180"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="纬度">
              <el-input-number
                v-model="form.lat"
                :precision="6"
                :controls="false"
                :min="-90"
                :max="90"
                placeholder="选填"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="佣金率" prop="commission_rate">
              <el-input-number
                v-model="form.commission_rate"
                :min="0"
                :max="100"
                :precision="2"
                :step="0.5"
                controls-position="right"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="指派团长">
              <el-input-number
                v-model="form.leader_id"
                :min="1"
                :precision="0"
                :controls="false"
                placeholder="团长用户ID，留空=平台自营"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="">
          <div class="form-tip">
            指派团长填写已存在的用户 ID，系统会自动把该用户设为团长并绑定本点；留空则为平台自营提货点。
          </div>
        </el-form-item>
        <el-form-item label="状态">
          <el-switch
            v-model="form.status"
            :active-value="1"
            :inactive-value="0"
            active-text="营业"
            inactive-text="关闭"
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
.cell-title {
  font-weight: 600;
  color: #1f2d3d;
}
.cell-sub {
  font-size: 12px;
  color: #909399;
  margin-top: 2px;
}
.cell-sub--center {
  text-align: center;
}
.cell-addr {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  color: #5a6677;
  line-height: 1.5;
}
.cell-addr__icon {
  margin-top: 2px;
  color: #ff9a2e;
  flex: 0 0 auto;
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
.form-tip {
  font-size: 12px;
  color: #c0c4cc;
  line-height: 1.6;
}
</style>
