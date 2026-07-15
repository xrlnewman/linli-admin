<script setup>
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { User, Lock } from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'

const router = useRouter()
const userStore = useUserStore()

const formRef = ref(null)
const loading = ref(false)

const form = reactive({
  username: 'admin',
  password: 'admin123',
})

const rules = {
  username: [{ required: true, message: '请输入账号', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }],
}

async function onSubmit() {
  if (!formRef.value) return
  // 表单校验
  const ok = await formRef.value.validate().catch(() => false)
  if (!ok) return

  loading.value = true
  try {
    await userStore.login(form.username, form.password)
    ElMessage.success('登录成功')
    router.push('/dashboard')
  } catch {
    // 业务/网络错误已在请求拦截器内统一提示，此处无需重复
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="login">
    <div class="login__card">
      <div class="login__brand">
        <div class="login__logo">邻</div>
        <h1 class="login__title">邻里管理后台</h1>
        <p class="login__subtitle">社区团购 · 运营管理平台</p>
      </div>

      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        size="large"
        class="login__form"
        @keyup.enter="onSubmit"
      >
        <el-form-item prop="username">
          <el-input
            v-model="form.username"
            placeholder="请输入账号"
            :prefix-icon="User"
            clearable
          />
        </el-form-item>
        <el-form-item prop="password">
          <el-input
            v-model="form.password"
            type="password"
            placeholder="请输入密码"
            :prefix-icon="Lock"
            show-password
            clearable
          />
        </el-form-item>
        <el-form-item>
          <el-button
            type="primary"
            class="login__submit"
            :loading="loading"
            @click="onSubmit"
          >
            登 录
          </el-button>
        </el-form-item>
      </el-form>

      <p class="login__tip">演示账号：admin / admin123</p>
    </div>
  </div>
</template>

<style scoped>
.login {
  height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #3a6df0 0%, #5b8def 40%, #7aa5f5 100%);
  position: relative;
  overflow: hidden;
}
/* 背景装饰光斑 */
.login::before,
.login::after {
  content: '';
  position: absolute;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.12);
}
.login::before {
  width: 420px;
  height: 420px;
  top: -120px;
  left: -100px;
}
.login::after {
  width: 320px;
  height: 320px;
  bottom: -100px;
  right: -80px;
}

.login__card {
  position: relative;
  z-index: 1;
  width: 380px;
  padding: 40px 36px 28px;
  background: #fff;
  border-radius: 16px;
  box-shadow: 0 20px 60px rgba(20, 40, 90, 0.25);
}
.login__brand {
  text-align: center;
  margin-bottom: 28px;
}
.login__logo {
  width: 56px;
  height: 56px;
  margin: 0 auto 14px;
  border-radius: 14px;
  background: linear-gradient(135deg, #4f8cff, #3366ff);
  color: #fff;
  font-size: 28px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 8px 18px rgba(51, 102, 255, 0.3);
}
.login__title {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  color: #1f2d3d;
}
.login__subtitle {
  margin: 8px 0 0;
  font-size: 13px;
  color: #909399;
}
.login__form {
  margin-top: 8px;
}
.login__submit {
  width: 100%;
  letter-spacing: 4px;
  font-weight: 600;
}
.login__tip {
  margin: 4px 0 0;
  text-align: center;
  font-size: 12px;
  color: #c0c4cc;
}
</style>
