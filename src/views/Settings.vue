<script setup>
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Setting } from '@element-plus/icons-vue'
import { settingApi } from '@/api'

// ============ 字段说明 / 占位文案（按 key 定制，密钥类给来源提示）============
const FIELD_HINTS = {
  // 基础
  site_name: { ph: '如：邻里优选', tip: '展示在小程序首页与各端标题' },
  service_phone: { ph: '如：400-000-0000', tip: '用户端「联系客服」展示的号码' },
  // 微信小程序
  wechat_mp_appid: { ph: '以 wx 开头的 AppID', tip: '微信公众平台 → 开发管理 → 开发设置' },
  wechat_mp_secret: { ph: '未配置', tip: '微信公众平台 → 开发设置 → AppSecret（仅显示一次，请妥善保存）' },
  // 支付
  pay_wechat_appid: { ph: '微信支付绑定的 AppID', tip: '与商户号关联的 AppID' },
  pay_wechat_mchid: { ph: '微信商户号', tip: '微信商户平台 → 账户中心 → 商户号' },
  pay_wechat_key: { ph: '未配置', tip: '微信商户平台 → API 安全 → APIv3 密钥' },
  pay_wechat_cert_public: { ph: '未配置', tip: '粘贴商户证书 apiclient_cert.pem 全文' },
  pay_wechat_cert_private: { ph: '未配置', tip: '粘贴商户私钥 apiclient_key.pem 全文' },
  pay_alipay_appid: { ph: '支付宝应用 AppID', tip: '支付宝开放平台 → 应用详情' },
  pay_alipay_private_key: { ph: '未配置', tip: '应用私钥（RSA2），在支付宝开放平台密钥工具生成' },
  pay_alipay_public_key: { ph: '未配置', tip: '支付宝公钥，从开放平台「接口加签方式」获取' },
  // 短信
  sms_access_key_id: { ph: 'AccessKeyId / SecretId', tip: '阿里云/腾讯云控制台 → 访问密钥' },
  sms_access_key_secret: { ph: '未配置', tip: 'AccessKeySecret / SecretKey（仅创建时可见）' },
  sms_sign_name: { ph: '如：邻里优选', tip: '短信服务控制台已审核通过的签名' },
  sms_template_verify: { ph: '如：SMS_123456789', tip: '验证码短信的模板 ID（CODE）' },
  // 快递
  express_key: { ph: '未配置', tip: '快递100 的 Key / 快递鸟的 ApiKey' },
  express_customer: { ph: 'Customer / EBusinessID', tip: '快递100 的 Customer / 快递鸟的 EBusinessID' },
}

function placeholderOf(field) {
  return FIELD_HINTS[field.key]?.ph || `请输入${field.label}`
}
function tipOf(field) {
  return FIELD_HINTS[field.key]?.tip || ''
}

// ============ 状态 ============
const loading = ref(false)
const activeTab = ref('')
const groups = ref([]) // [{ key, label, fields:[{key,label,type,options?,value}] }]
// 每组一个 model：{ groupKey: { fieldKey: value } }
const models = reactive({})
// 每组独立 saving 状态
const saving = reactive({})

// switch 值统一成布尔（后端历史值可能是 "1"/1/"true" 等）
function toBool(v) {
  return v === true || v === 1 || v === '1' || v === 'true'
}

async function load() {
  loading.value = true
  try {
    const data = await settingApi.get()
    const list = data?.groups || []
    groups.value = list
    // 初始化各组 model
    for (const g of list) {
      const m = {}
      for (const f of g.fields) {
        m[f.key] = f.type === 'switch' ? toBool(f.value) : (f.value ?? '')
      }
      models[g.key] = reactive(m)
      saving[g.key] = false
    }
    if (list.length && !activeTab.value) activeTab.value = list[0].key
  } catch {
    // 拦截器已统一提示
    groups.value = []
  } finally {
    loading.value = false
  }
}

// 保存某一组：只提交本组字段
async function save(group) {
  const model = models[group.key]
  if (!model) return
  const settings = {}
  for (const f of group.fields) {
    settings[f.key] = model[f.key]
  }
  saving[group.key] = true
  try {
    await settingApi.update({ settings })
    ElMessage.success(`「${group.label}」已保存`)
  } catch {
    // 拦截器已统一提示
  } finally {
    saving[group.key] = false
  }
}

onMounted(load)
</script>

<template>
  <div class="page" v-loading="loading">
    <el-card shadow="never" class="page__card">
      <template #header>
        <div class="page__head">
          <div class="page__head-main">
            <el-icon class="page__head-icon"><Setting /></el-icon>
            <span class="page__head-title">系统设置</span>
          </div>
          <span class="page__head-sub">配置第三方密钥与平台基础开关，修改后点对应分组的「保存」生效</span>
        </div>
      </template>

      <el-empty v-if="!loading && !groups.length" description="暂无可配置项" />

      <el-tabs v-else v-model="activeTab" class="page__tabs">
        <el-tab-pane
          v-for="g in groups"
          :key="g.key"
          :label="g.label"
          :name="g.key"
        >
          <el-form
            v-if="models[g.key]"
            :model="models[g.key]"
            label-width="160px"
            label-position="right"
            class="settings-form"
          >
            <el-form-item
              v-for="f in g.fields"
              :key="f.key"
              :label="f.label"
            >
              <!-- 开关 -->
              <template v-if="f.type === 'switch'">
                <el-switch
                  v-model="models[g.key][f.key]"
                  active-text="开启"
                  inactive-text="关闭"
                  inline-prompt
                />
              </template>

              <!-- 下拉选择 -->
              <template v-else-if="f.type === 'select'">
                <el-select
                  v-model="models[g.key][f.key]"
                  :placeholder="`请选择${f.label}`"
                  style="width: 320px"
                >
                  <el-option
                    v-for="o in f.options || []"
                    :key="o.value"
                    :label="o.label"
                    :value="o.value"
                  />
                </el-select>
              </template>

              <!-- 多行文本（证书 / 私钥等） -->
              <template v-else-if="f.type === 'textarea'">
                <el-input
                  v-model="models[g.key][f.key]"
                  type="textarea"
                  :rows="4"
                  :placeholder="placeholderOf(f)"
                  class="settings-form__wide"
                />
              </template>

              <!-- 密码 / 密钥 -->
              <template v-else-if="f.type === 'password'">
                <el-input
                  v-model="models[g.key][f.key]"
                  type="password"
                  show-password
                  autocomplete="new-password"
                  :placeholder="placeholderOf(f)"
                  clearable
                  class="settings-form__field"
                />
              </template>

              <!-- 普通文本 -->
              <template v-else>
                <el-input
                  v-model="models[g.key][f.key]"
                  :placeholder="placeholderOf(f)"
                  clearable
                  class="settings-form__field"
                />
              </template>

              <!-- 字段说明 -->
              <div v-if="tipOf(f)" class="settings-form__tip">{{ tipOf(f) }}</div>
            </el-form-item>

            <el-form-item class="settings-form__actions">
              <el-button
                type="primary"
                :loading="saving[g.key]"
                @click="save(g)"
              >
                保存{{ g.label }}
              </el-button>
            </el-form-item>
          </el-form>
        </el-tab-pane>
      </el-tabs>
    </el-card>
  </div>
</template>

<style scoped>
.page__card {
  border-radius: 12px;
}
.page__head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}
.page__head-main {
  display: flex;
  align-items: center;
  gap: 8px;
}
.page__head-icon {
  font-size: 20px;
  color: #3366ff;
}
.page__head-title {
  font-size: 16px;
  font-weight: 600;
  color: #1f2d3d;
}
.page__head-sub {
  font-size: 13px;
  color: #909399;
}
.page__tabs {
  margin-top: 4px;
}
.settings-form {
  max-width: 760px;
  padding-top: 8px;
}
/* 输入框统一宽度，整页对齐美观 */
.settings-form__field {
  width: 320px;
}
.settings-form__wide {
  width: 520px;
}
.settings-form__tip {
  width: 100%;
  margin-top: 4px;
  font-size: 12px;
  color: #c0c4cc;
  line-height: 1.5;
}
.settings-form__actions {
  margin-top: 8px;
}
.settings-form__actions :deep(.el-form-item__content) {
  margin-left: 0 !important;
}
</style>
