<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import dayjs from 'dayjs'
import { categoryApi } from '@/api'
import StatCard from '@/components/StatCard.vue'

// ============ 列表（树） ============
const loading = ref(false)
const tree = ref([]) // 顶级列表，每项带 children

async function load() {
  loading.value = true
  try {
    const data = await categoryApi.list()
    // 信封已拆：分类返回裸数组（顶级 + children）
    tree.value = Array.isArray(data) ? data : data?.list || []
  } catch {
    tree.value = []
  } finally {
    loading.value = false
  }
}

// 顶级分类（供新增/编辑时选父级）
const topCategories = computed(() => tree.value || [])

// 统计
const stats = computed(() => {
  const tops = tree.value || []
  let children = 0
  let enabled = 0
  for (const t of tops) {
    if (Number(t.status) === 1) enabled++
    const cs = t.children || []
    children += cs.length
    for (const c of cs) if (Number(c.status) === 1) enabled++
  }
  return {
    top: tops.length,
    children,
    total: tops.length + children,
    enabled,
  }
})

// ============ 新增 / 编辑 弹窗 ============
const dialog = reactive({ visible: false, mode: 'create', submitting: false })
const formRef = ref()
const form = reactive({
  id: null,
  parent_id: 0,
  name: '',
  icon: '',
  sort: 0,
  status: 1,
})

const rules = {
  name: [
    { required: true, message: '请输入分类名称', trigger: 'blur' },
    { max: 50, message: '名称最长 50 个字符', trigger: 'blur' },
  ],
}

function resetForm() {
  form.id = null
  form.parent_id = 0
  form.name = ''
  form.icon = ''
  form.sort = 0
  form.status = 1
}

// 新增顶级
function openCreateTop() {
  dialog.mode = 'create'
  resetForm()
  form.parent_id = 0
  dialog.visible = true
  formRef.value?.clearValidate?.()
}

// 在某顶级下新增子分类
function openCreateChild(parent) {
  dialog.mode = 'create'
  resetForm()
  form.parent_id = parent.id
  dialog.visible = true
  formRef.value?.clearValidate?.()
}

function openEdit(row) {
  dialog.mode = 'edit'
  form.id = row.id
  form.parent_id = Number(row.parent_id ?? 0)
  form.name = row.name
  form.icon = row.icon || ''
  form.sort = Number(row.sort ?? 0)
  form.status = Number(row.status ?? 1)
  dialog.visible = true
  formRef.value?.clearValidate?.()
}

// 编辑时：自身已有子分类则不能再改为子分类（与后端约束一致）
const hasOwnChildren = computed(() => {
  if (dialog.mode !== 'edit' || !form.id) return false
  const self = (tree.value || []).find((t) => t.id === form.id)
  return !!(self && (self.children || []).length)
})
// 父级下拉可选项：编辑时排除自己
const parentOptions = computed(() =>
  topCategories.value.filter((t) => t.id !== form.id),
)

async function submitForm() {
  if (!formRef.value) return
  await formRef.value.validate(async (valid) => {
    if (!valid) return
    dialog.submitting = true
    const payload = {
      parent_id: Number(form.parent_id) || 0,
      name: form.name.trim(),
      icon: form.icon || null,
      sort: Number(form.sort) || 0,
      status: form.status,
    }
    try {
      if (dialog.mode === 'create') {
        await categoryApi.create(payload)
        ElMessage.success('分类已创建')
      } else {
        await categoryApi.update(form.id, payload)
        ElMessage.success('分类已更新')
      }
      dialog.visible = false
      await load()
    } catch {
      // 失败由拦截器统一提示（两级约束 / 父级不存在等）
    } finally {
      dialog.submitting = false
    }
  })
}

// ============ 删除 ============
async function handleDelete(row) {
  const isTop = Number(row.parent_id ?? 0) === 0
  const extra = isTop
    ? '（若存在子分类或被商品引用将无法删除）'
    : '（若被商品引用将无法删除）'
  try {
    await ElMessageBox.confirm(
      `确定删除分类「${row.name}」吗？${extra}`,
      '删除确认',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'error' },
    )
  } catch {
    return
  }
  try {
    await categoryApi.remove(row.id)
    ElMessage.success('分类已删除')
    await load()
  } catch {
    // 后端拒绝时拦截器会提示具体原因（存在子分类 / 存在商品）
  }
}

function fmtDate(v) {
  return v ? dayjs(v).format('YYYY-MM-DD HH:mm') : '-'
}

onMounted(load)
</script>

<template>
  <div class="page">
    <!-- 统计卡片 -->
    <el-row :gutter="16" class="page__stats">
      <el-col :xs="12" :sm="12" :lg="6">
        <StatCard
          label="分类总数"
          :value="stats.total"
          icon="Menu"
          theme="primary"
          sub="顶级 + 子级合计"
        />
      </el-col>
      <el-col :xs="12" :sm="12" :lg="6">
        <StatCard
          label="顶级分类"
          :value="stats.top"
          icon="Files"
          theme="success"
          sub="一级分类数量"
        />
      </el-col>
      <el-col :xs="12" :sm="12" :lg="6">
        <StatCard
          label="子级分类"
          :value="stats.children"
          icon="Document"
          theme="warning"
          sub="二级分类数量"
        />
      </el-col>
      <el-col :xs="12" :sm="12" :lg="6">
        <StatCard
          label="启用中"
          :value="stats.enabled"
          icon="CircleCheck"
          theme="info"
          sub="状态为正常的分类"
        />
      </el-col>
    </el-row>

    <!-- 主体 -->
    <el-card shadow="never" class="page__card">
      <div class="toolbar">
        <div class="toolbar__hint">
          <el-icon><InfoFilled /></el-icon>
          <span>仅支持两级分类，点击行尾「加子级」可在顶级分类下新增子分类。</span>
        </div>
        <el-button type="primary" @click="openCreateTop">
          <el-icon><Plus /></el-icon>新增顶级分类
        </el-button>
      </div>

      <el-table
        v-loading="loading"
        :data="tree"
        row-key="id"
        border
        default-expand-all
        :tree-props="{ children: 'children' }"
        style="width: 100%"
        :header-cell-style="{ background: '#f7f9fc', color: '#5a6677' }"
      >
        <el-table-column label="分类名称" min-width="260">
          <template #default="{ row }">
            <span class="cell-cat">
              <span class="cell-cat__icon">{{ row.icon || '📁' }}</span>
              <span class="cell-cat__name">{{ row.name }}</span>
              <el-tag
                v-if="Number(row.parent_id ?? 0) === 0"
                size="small"
                type="primary"
                effect="plain"
                >顶级</el-tag
              >
              <el-tag v-else size="small" type="info" effect="plain">子级</el-tag>
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="id" label="编码" width="90" align="center" />
        <el-table-column prop="sort" label="排序" width="90" align="center" />
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="Number(row.status) === 1 ? 'success' : 'info'" effect="dark">
              {{ Number(row.status) === 1 ? '启用' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="170" align="center">
          <template #default="{ row }">
            <span class="cell-date">{{ fmtDate(row.created_at) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="220" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="Number(row.parent_id ?? 0) === 0"
              link
              type="success"
              @click="openCreateChild(row)"
              >加子级</el-button
            >
            <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button link type="danger" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无分类，点击右上角新增" :image-size="100" />
        </template>
      </el-table>
    </el-card>

    <!-- 新增 / 编辑 弹窗 -->
    <el-dialog
      v-model="dialog.visible"
      :title="dialog.mode === 'create' ? '新增分类' : '编辑分类'"
      width="500px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="88px"
        label-position="right"
      >
        <el-form-item label="父级分类">
          <el-select
            v-model="form.parent_id"
            placeholder="顶级分类"
            style="width: 100%"
            :disabled="hasOwnChildren"
          >
            <el-option label="顶级分类（无父级）" :value="0" />
            <el-option
              v-for="t in parentOptions"
              :key="t.id"
              :label="`${t.icon || '📁'} ${t.name}`"
              :value="t.id"
            />
          </el-select>
          <div v-if="hasOwnChildren" class="form-tip">
            该分类下已有子分类，不能再设为子分类。
          </div>
        </el-form-item>
        <el-form-item label="分类名称" prop="name">
          <el-input v-model="form.name" placeholder="请输入分类名称" maxlength="50" />
        </el-form-item>
        <el-form-item label="图标">
          <el-input
            v-model="form.icon"
            placeholder="可填 emoji，如 🥬（选填）"
            maxlength="20"
          />
          <div class="form-tip">支持 emoji 图标，留空则显示默认文件夹图标。</div>
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number
            v-model="form.sort"
            :min="0"
            :precision="0"
            controls-position="right"
            style="width: 180px"
          />
          <span class="form-suffix">数值越小越靠前</span>
        </el-form-item>
        <el-form-item label="状态">
          <el-switch
            v-model="form.status"
            :active-value="1"
            :inactive-value="0"
            active-text="启用"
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
.toolbar__hint {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #909399;
}
.cell-cat {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.cell-cat__icon {
  font-size: 18px;
}
.cell-cat__name {
  font-weight: 600;
  color: #1f2d3d;
}
.cell-date {
  color: #909399;
  font-size: 13px;
}
.form-suffix {
  margin-left: 8px;
  color: #c0c4cc;
  font-size: 12px;
}
.form-tip {
  margin-top: 4px;
  font-size: 12px;
  color: #c0c4cc;
  line-height: 1.5;
}
</style>
