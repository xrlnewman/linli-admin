<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { roleApi } from '@/api'
import StatCard from '@/components/StatCard.vue'

// ============ 列表数据 ============
const loading = ref(false)
const roles = ref([]) // 角色数组
const permGroups = ref([]) // [{module,label,permissions:[{name,label}]}]

// 角色 name → 友好显示名（后端只返回 name，没有 label，这里做映射兜底）
const ROLE_LABELS = {
  super: '超级管理员',
  operator: '运营',
  admin: '管理员',
  editor: '编辑',
  viewer: '只读',
}
function roleLabel(r) {
  return ROLE_LABELS[r?.name] || r?.name || '-'
}

// ============ 统计卡片 ============
// 全部权限项总数（去重后所有可分配权限的数量）
const totalPermItems = computed(() =>
  permGroups.value.reduce((sum, g) => sum + (g.permissions?.length || 0), 0),
)
const cards = computed(() => [
  {
    label: '角色总数',
    value: roles.value.length,
    icon: 'UserFilled',
    theme: 'primary',
    sub: '系统中已配置的角色',
  },
  {
    label: '权限项数',
    value: totalPermItems.value,
    icon: 'Key',
    theme: 'success',
    sub: '可分配的权限点总数',
  },
  {
    label: '自定义角色',
    value: roles.value.filter((r) => !r.builtin).length,
    icon: 'EditPen',
    theme: 'warning',
    sub: '非内置、可编辑删除',
  },
  {
    label: '账号总数',
    value: roles.value.reduce((sum, r) => sum + (r.users_count || 0), 0),
    icon: 'Avatar',
    theme: 'info',
    sub: '已分配角色的账号数',
  },
])

// ============ 加载 ============
async function loadRoles() {
  loading.value = true
  try {
    roles.value = (await roleApi.list()) || []
  } finally {
    loading.value = false
  }
}
async function loadPermissions() {
  permGroups.value = (await roleApi.permissions()) || []
}

onMounted(async () => {
  await Promise.all([loadRoles(), loadPermissions()])
})

// ============ 权限配置弹窗 ============
const dialogVisible = ref(false)
const submitting = ref(false)
const formRef = ref()
// mode: create | edit
const form = reactive({
  mode: 'create',
  id: null,
  name: '',
  builtin: false,
  checked: [], // 勾选的权限 name 数组
})

const dialogTitle = computed(() =>
  form.mode === 'create'
    ? '新建角色'
    : `配置权限 · ${roleLabel({ name: form.name })}`,
)

const rules = {
  name: [
    { required: true, message: '请输入角色标识', trigger: 'blur' },
    {
      pattern: /^[a-zA-Z][a-zA-Z0-9_]*$/,
      message: '以字母开头，仅含字母、数字、下划线',
      trigger: 'blur',
    },
  ],
}

// 某分组的全部权限 name
function groupNames(group) {
  return (group.permissions || []).map((p) => p.name)
}
// 该分组是否「全选」
function isGroupAllChecked(group) {
  const names = groupNames(group)
  return names.length > 0 && names.every((n) => form.checked.includes(n))
}
// 该分组是否「半选」（部分选中）
function isGroupIndeterminate(group) {
  const names = groupNames(group)
  const sel = names.filter((n) => form.checked.includes(n)).length
  return sel > 0 && sel < names.length
}
// 分组全选 / 取消全选
function toggleGroup(group, val) {
  const names = groupNames(group)
  if (val) {
    // 合并去重
    form.checked = Array.from(new Set([...form.checked, ...names]))
  } else {
    form.checked = form.checked.filter((n) => !names.includes(n))
  }
}

// 顶部「全选 / 清空」
const allPermNames = computed(() =>
  permGroups.value.flatMap((g) => groupNames(g)),
)
const isAllChecked = computed(
  () =>
    allPermNames.value.length > 0 &&
    allPermNames.value.every((n) => form.checked.includes(n)),
)
const isAllIndeterminate = computed(() => {
  const sel = allPermNames.value.filter((n) =>
    form.checked.includes(n),
  ).length
  return sel > 0 && sel < allPermNames.value.length
})
function toggleAll(val) {
  form.checked = val ? [...allPermNames.value] : []
}

// 打开「新建」
function openCreate() {
  form.mode = 'create'
  form.id = null
  form.name = ''
  form.builtin = false
  form.checked = []
  dialogVisible.value = true
  formRef.value?.clearValidate?.()
}

// 打开「配置权限」（编辑回填）
function openEdit(row) {
  form.mode = 'edit'
  form.id = row.id
  form.name = row.name
  form.builtin = !!row.builtin
  // 回填已有权限（过滤掉已下线、不在当前权限表里的脏数据）
  const valid = new Set(allPermNames.value)
  form.checked = (row.permissions || []).filter((n) => valid.has(n))
  dialogVisible.value = true
  formRef.value?.clearValidate?.()
}

// 提交
async function handleSubmit() {
  // 新建时校验角色标识
  if (form.mode === 'create') {
    try {
      await formRef.value.validate()
    } catch {
      return
    }
  }
  if (form.checked.length === 0) {
    ElMessage.warning('请至少勾选一项权限')
    return
  }
  submitting.value = true
  try {
    if (form.mode === 'create') {
      await roleApi.create({ name: form.name, permissions: form.checked })
      ElMessage.success('角色已创建')
    } else {
      await roleApi.update(form.id, { permissions: form.checked })
      ElMessage.success('权限已更新')
    }
    dialogVisible.value = false
    await loadRoles()
  } finally {
    submitting.value = false
  }
}

// ============ 删除 ============
async function handleDelete(row) {
  // 前端防御：内置角色禁删、有账号占用禁删（后端同样会拦）
  if (row.builtin) {
    ElMessage.warning('内置角色不可删除')
    return
  }
  if (row.users_count > 0) {
    ElMessage.warning(`该角色下还有 ${row.users_count} 个账号，无法删除`)
    return
  }
  try {
    await ElMessageBox.confirm(
      `确定删除角色「${roleLabel(row)}」吗？此操作不可恢复。`,
      '删除角色',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  await roleApi.remove(row.id)
  ElMessage.success('角色已删除')
  await loadRoles()
}
</script>

<template>
  <div v-loading="loading" class="roles">
    <!-- 头部 -->
    <div class="page-head">
      <div>
        <h2>角色权限</h2>
        <p>管理系统角色及其可访问的功能权限。</p>
      </div>
      <el-button type="primary" :icon="'Plus'" @click="openCreate">
        新建角色
      </el-button>
    </div>

    <!-- 统计卡片 -->
    <el-row :gutter="20">
      <el-col
        v-for="(c, i) in cards"
        :key="i"
        :xs="24"
        :sm="12"
        :lg="6"
        class="roles__col"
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

    <!-- 角色表格 -->
    <el-card shadow="never" class="roles__card">
      <el-table :data="roles" stripe style="width: 100%">
        <el-table-column label="角色" min-width="200">
          <template #default="{ row }">
            <div class="role-cell">
              <span class="role-cell__label">{{ roleLabel(row) }}</span>
              <el-tag size="small" type="info" effect="plain">{{ row.name }}</el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="权限数" width="110" align="center">
          <template #default="{ row }">
            <el-tag type="success" effect="light" round>
              {{ row.permissions_count ?? row.permissions?.length ?? 0 }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="账号数" width="110" align="center">
          <template #default="{ row }">
            <el-tag
              :type="row.users_count > 0 ? 'primary' : 'info'"
              effect="light"
              round
            >
              {{ row.users_count ?? 0 }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="类型" width="110" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.builtin" type="warning" effect="dark" size="small">
              内置
            </el-tag>
            <el-tag v-else type="success" effect="plain" size="small">自定义</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" align="right" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" :icon="'Setting'" @click="openEdit(row)">
              配置权限
            </el-button>
            <el-tooltip
              :disabled="!row.builtin && !(row.users_count > 0)"
              :content="
                row.builtin
                  ? '内置角色不可删除'
                  : '该角色下仍有账号，无法删除'
              "
              placement="top"
            >
              <span>
                <el-button
                  link
                  type="danger"
                  :icon="'Delete'"
                  :disabled="row.builtin || row.users_count > 0"
                  @click="handleDelete(row)"
                >
                  删除
                </el-button>
              </span>
            </el-tooltip>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无角色数据" :image-size="120" />
        </template>
      </el-table>
    </el-card>

    <!-- 权限配置弹窗 -->
    <el-dialog
      v-model="dialogVisible"
      :title="dialogTitle"
      width="720px"
      top="6vh"
      destroy-on-close
    >
      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="88px"
      >
        <el-form-item v-if="form.mode === 'create'" label="角色标识" prop="name">
          <el-input
            v-model.trim="form.name"
            placeholder="英文标识，如 editor / finance"
            maxlength="32"
          />
        </el-form-item>
        <el-form-item v-else label="角色">
          <div class="role-cell">
            <span class="role-cell__label">{{ roleLabel({ name: form.name }) }}</span>
            <el-tag size="small" type="info" effect="plain">{{ form.name }}</el-tag>
            <el-tag v-if="form.builtin" size="small" type="warning" effect="dark">
              内置
            </el-tag>
          </div>
        </el-form-item>

        <el-form-item label="权限">
          <div class="perm-tree">
            <!-- 顶部全选条 -->
            <div class="perm-tree__toolbar">
              <el-checkbox
                :model-value="isAllChecked"
                :indeterminate="isAllIndeterminate"
                @change="toggleAll"
              >
                全选所有权限
              </el-checkbox>
              <span class="perm-tree__count">
                已选 {{ form.checked.length }} / {{ allPermNames.length }}
              </span>
            </div>

            <el-scrollbar max-height="46vh">
              <div
                v-for="group in permGroups"
                :key="group.module"
                class="perm-group"
              >
                <div class="perm-group__head">
                  <el-checkbox
                    :model-value="isGroupAllChecked(group)"
                    :indeterminate="isGroupIndeterminate(group)"
                    @change="(v) => toggleGroup(group, v)"
                  >
                    <span class="perm-group__title">{{ group.label }}</span>
                    <span class="perm-group__module">{{ group.module }}</span>
                  </el-checkbox>
                </div>
                <el-checkbox-group v-model="form.checked" class="perm-group__items">
                  <el-checkbox
                    v-for="p in group.permissions"
                    :key="p.name"
                    :value="p.name"
                    :label="p.name"
                    class="perm-item"
                  >
                    {{ p.label }}
                  </el-checkbox>
                </el-checkbox-group>
              </div>
              <el-empty
                v-if="permGroups.length === 0"
                description="暂无可分配权限"
                :image-size="90"
              />
            </el-scrollbar>
          </div>
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">
          {{ form.mode === 'create' ? '创建' : '保存' }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.page-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}
.page-head h2 {
  margin: 0 0 6px;
  font-size: 20px;
  color: #1f2d3d;
}
.page-head p {
  margin: 0;
  font-size: 13px;
  color: #909399;
}
.roles__col {
  margin-bottom: 20px;
}
.roles__card {
  border-radius: 12px;
}

/* 角色单元格 */
.role-cell {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.role-cell__label {
  font-weight: 600;
  color: #1f2d3d;
}

/* 权限树 */
.perm-tree {
  width: 100%;
  border: 1px solid #ebeef5;
  border-radius: 10px;
  overflow: hidden;
}
.perm-tree__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  background: #f7f9fc;
  border-bottom: 1px solid #ebeef5;
}
.perm-tree__count {
  font-size: 12px;
  color: #909399;
}
.perm-group {
  padding: 12px 14px;
  border-bottom: 1px dashed #eef0f4;
}
.perm-group:last-child {
  border-bottom: none;
}
.perm-group__head {
  margin-bottom: 6px;
}
.perm-group__title {
  font-weight: 600;
  color: #303133;
}
.perm-group__module {
  margin-left: 8px;
  font-size: 12px;
  color: #c0c4cc;
}
.perm-group__items {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 24px;
  padding-left: 24px;
}
.perm-item {
  margin-right: 0;
}
</style>
