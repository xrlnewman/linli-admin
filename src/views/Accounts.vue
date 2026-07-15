<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import dayjs from 'dayjs'
import { accountApi, roleApi } from '@/api'
import StatCard from '@/components/StatCard.vue'

// 角色 name → 友好显示名（后端只返回 name，没有 label）
const ROLE_LABELS = {
  super: '超级管理员',
  operator: '运营',
  admin: '管理员',
  editor: '编辑',
  viewer: '只读',
}
function roleLabel(name) {
  return ROLE_LABELS[name] || name
}

// ============ 列表 ============
const loading = ref(false)
const list = ref([])
const total = ref(0)
const page = ref(1)
const perPage = ref(15)
const keyword = ref('')

const roleOptions = ref([]) // [{name}]，多选用

async function loadRoles() {
  roleOptions.value = (await roleApi.list()) || []
}

async function loadList() {
  loading.value = true
  try {
    const params = { page: page.value, per_page: perPage.value }
    if (keyword.value.trim()) params.keyword = keyword.value.trim()
    const data = await accountApi.list(params)
    // 分页信封：{ list, total, page, per_page, last_page }
    list.value = data?.list || []
    total.value = data?.total || 0
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  await Promise.all([loadRoles(), loadList()])
})

// 关键词搜索 / 重置
function handleSearch() {
  page.value = 1
  loadList()
}
function handleReset() {
  keyword.value = ''
  page.value = 1
  loadList()
}
function handlePageChange(p) {
  page.value = p
  loadList()
}

// ============ 统计卡片 ============
// 各角色账号数（基于当前页/全量列表做粗略统计，total 用接口真实总数）
const enabledCount = computed(
  () => list.value.filter((a) => a.status === 1).length,
)
const disabledCount = computed(
  () => list.value.filter((a) => a.status !== 1).length,
)
// 角色分布：取数量最多的一个角色做副标题展示
const roleDistText = computed(() => {
  const map = {}
  list.value.forEach((a) => {
    (a.roles || []).forEach((r) => {
      map[r] = (map[r] || 0) + 1
    })
  })
  const entries = Object.entries(map).sort((a, b) => b[1] - a[1])
  if (!entries.length) return '暂无角色分配'
  return entries
    .map(([name, n]) => `${roleLabel(name)} ${n}`)
    .join(' · ')
})
const distinctRoleCount = computed(() => {
  const s = new Set()
  list.value.forEach((a) => (a.roles || []).forEach((r) => s.add(r)))
  return s.size
})

const cards = computed(() => [
  {
    label: '账号总数',
    value: total.value,
    icon: 'User',
    theme: 'primary',
    sub: '系统全部管理账号',
  },
  {
    label: '涉及角色',
    value: distinctRoleCount.value,
    icon: 'UserFilled',
    theme: 'info',
    sub: roleDistText.value,
  },
  {
    label: '已启用',
    value: enabledCount.value,
    icon: 'CircleCheck',
    theme: 'success',
    sub: '当前页可正常登录账号',
  },
  {
    label: '已停用',
    value: disabledCount.value,
    icon: 'CircleClose',
    theme: 'danger',
    sub: '当前页被禁用账号',
  },
])

// ============ 时间格式化 ============
function fmtTime(t) {
  return t ? dayjs(t).format('YYYY-MM-DD HH:mm') : '从未登录'
}

// ============ 新建 / 编辑弹窗 ============
const dialogVisible = ref(false)
const submitting = ref(false)
const formRef = ref()
const form = reactive({
  mode: 'create', // create | edit
  id: null,
  username: '',
  name: '',
  password: '',
  roles: [],
  status: 1,
})
const dialogTitle = computed(() =>
  form.mode === 'create' ? '新建账号' : '编辑账号',
)

const rules = computed(() => ({
  username: [
    { required: true, message: '请输入用户名', trigger: 'blur' },
    { min: 3, max: 32, message: '长度 3 ~ 32 个字符', trigger: 'blur' },
  ],
  name: [{ required: true, message: '请输入姓名', trigger: 'blur' }],
  password:
    form.mode === 'create'
      ? [
          { required: true, message: '请输入初始密码', trigger: 'blur' },
          { min: 6, max: 32, message: '长度 6 ~ 32 个字符', trigger: 'blur' },
        ]
      : [],
  roles: [
    {
      type: 'array',
      required: true,
      min: 1,
      message: '请至少选择一个角色',
      trigger: 'change',
    },
  ],
}))

function openCreate() {
  form.mode = 'create'
  form.id = null
  form.username = ''
  form.name = ''
  form.password = ''
  form.roles = []
  form.status = 1
  dialogVisible.value = true
  formRef.value?.clearValidate?.()
}

function openEdit(row) {
  form.mode = 'edit'
  form.id = row.id
  form.username = row.username
  form.name = row.name
  form.password = ''
  form.roles = [...(row.roles || [])]
  form.status = row.status === 1 ? 1 : 0
  dialogVisible.value = true
  formRef.value?.clearValidate?.()
}

async function handleSubmit() {
  try {
    await formRef.value.validate()
  } catch {
    return
  }
  submitting.value = true
  try {
    if (form.mode === 'create') {
      await accountApi.create({
        username: form.username,
        name: form.name,
        password: form.password,
        roles: form.roles,
      })
      ElMessage.success('账号已创建')
    } else {
      // 编辑：username 不可改，仅提交 name / status / roles
      await accountApi.update(form.id, {
        name: form.name,
        status: form.status,
        roles: form.roles,
      })
      ElMessage.success('账号已更新')
    }
    dialogVisible.value = false
    await loadList()
  } finally {
    submitting.value = false
  }
}

// ============ 重置密码 ============
async function handleResetPassword(row) {
  let value
  try {
    const res = await ElMessageBox.prompt(
      `为账号「${row.username}」设置新密码（6 ~ 32 位）`,
      '重置密码',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        inputType: 'password',
        inputPlaceholder: '请输入新密码',
        inputPattern: /^.{6,32}$/,
        inputErrorMessage: '密码长度需为 6 ~ 32 位',
      },
    )
    value = res.value
  } catch {
    return // 取消
  }
  await accountApi.resetPassword(row.id, value)
  ElMessage.success('密码已重置')
}

// ============ 删除 ============
function isSuperAdmin(row) {
  // 超管账号：username=admin 或带 super 角色，禁删
  return row.username === 'admin' || (row.roles || []).includes('super')
}

async function handleDelete(row) {
  if (isSuperAdmin(row)) {
    ElMessage.warning('超级管理员账号不可删除')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确定删除账号「${row.username}」吗？此操作不可恢复。`,
      '删除账号',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  await accountApi.remove(row.id)
  ElMessage.success('账号已删除')
  // 删除后若当前页空了且非第一页，回退一页
  if (list.value.length === 1 && page.value > 1) page.value -= 1
  await loadList()
}
</script>

<template>
  <div v-loading="loading" class="accounts">
    <!-- 头部 -->
    <div class="page-head">
      <div>
        <h2>账号管理</h2>
        <p>管理后台登录账号、分配角色与登录状态。</p>
      </div>
      <el-button type="primary" :icon="'Plus'" @click="openCreate">
        新建账号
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
        class="accounts__col"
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

    <!-- 筛选 + 表格 -->
    <el-card shadow="never" class="accounts__card">
      <div class="accounts__filter">
        <el-input
          v-model="keyword"
          placeholder="搜索用户名 / 姓名"
          clearable
          :prefix-icon="'Search'"
          style="width: 260px"
          @keyup.enter="handleSearch"
          @clear="handleSearch"
        />
        <el-button type="primary" :icon="'Search'" @click="handleSearch">
          查询
        </el-button>
        <el-button :icon="'Refresh'" @click="handleReset">重置</el-button>
      </div>

      <el-table :data="list" stripe style="width: 100%">
        <el-table-column prop="username" label="用户名" min-width="140">
          <template #default="{ row }">
            <div class="acct-user">
              <span class="acct-user__name">{{ row.username }}</span>
              <el-tag
                v-if="isSuperAdmin(row)"
                size="small"
                type="warning"
                effect="dark"
              >
                超管
              </el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="name" label="姓名" min-width="120" />
        <el-table-column label="角色" min-width="180">
          <template #default="{ row }">
            <template v-if="row.roles && row.roles.length">
              <el-tag
                v-for="r in row.roles"
                :key="r"
                size="small"
                type="primary"
                effect="light"
                class="acct-role-tag"
              >
                {{ roleLabel(r) }}
              </el-tag>
            </template>
            <span v-else class="acct-empty">未分配</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag
              :type="row.status === 1 ? 'success' : 'info'"
              effect="light"
              round
            >
              {{ row.status === 1 ? '启用' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="最后登录" width="170" align="center">
          <template #default="{ row }">
            <span :class="{ 'acct-empty': !row.last_login_at }">
              {{ fmtTime(row.last_login_at) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="280" align="right" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" :icon="'Edit'" @click="openEdit(row)">
              编辑
            </el-button>
            <el-button
              link
              type="warning"
              :icon="'Key'"
              @click="handleResetPassword(row)"
            >
              重置密码
            </el-button>
            <el-tooltip
              :disabled="!isSuperAdmin(row)"
              content="超级管理员账号不可删除"
              placement="top"
            >
              <span>
                <el-button
                  link
                  type="danger"
                  :icon="'Delete'"
                  :disabled="isSuperAdmin(row)"
                  @click="handleDelete(row)"
                >
                  删除
                </el-button>
              </span>
            </el-tooltip>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无账号数据" :image-size="120" />
        </template>
      </el-table>

      <div class="accounts__pager">
        <el-pagination
          background
          layout="total, prev, pager, next"
          :total="total"
          :current-page="page"
          :page-size="perPage"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>

    <!-- 新建 / 编辑弹窗 -->
    <el-dialog
      v-model="dialogVisible"
      :title="dialogTitle"
      width="480px"
      destroy-on-close
    >
      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="88px"
      >
        <el-form-item label="用户名" prop="username">
          <el-input
            v-model.trim="form.username"
            :disabled="form.mode === 'edit'"
            placeholder="登录用户名"
            maxlength="32"
          />
          <div v-if="form.mode === 'edit'" class="form-tip">
            用户名创建后不可修改
          </div>
        </el-form-item>
        <el-form-item label="姓名" prop="name">
          <el-input v-model.trim="form.name" placeholder="真实姓名 / 昵称" maxlength="32" />
        </el-form-item>
        <el-form-item v-if="form.mode === 'create'" label="初始密码" prop="password">
          <el-input
            v-model="form.password"
            type="password"
            show-password
            placeholder="6 ~ 32 位"
            maxlength="32"
          />
        </el-form-item>
        <el-form-item label="角色" prop="roles">
          <el-select
            v-model="form.roles"
            multiple
            collapse-tags
            collapse-tags-tooltip
            placeholder="请选择角色"
            style="width: 100%"
          >
            <el-option
              v-for="r in roleOptions"
              :key="r.name"
              :label="roleLabel(r.name)"
              :value="r.name"
            />
          </el-select>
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
.accounts__col {
  margin-bottom: 20px;
}
.accounts__card {
  border-radius: 12px;
}
.accounts__filter {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}
.accounts__pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

.acct-user {
  display: flex;
  align-items: center;
  gap: 8px;
}
.acct-user__name {
  font-weight: 600;
  color: #1f2d3d;
}
.acct-role-tag {
  margin-right: 6px;
}
.acct-role-tag:last-child {
  margin-right: 0;
}
.acct-empty {
  color: #c0c4cc;
}
.form-tip {
  width: 100%;
  font-size: 12px;
  color: #c0c4cc;
  line-height: 1.6;
}
</style>
