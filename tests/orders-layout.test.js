import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

test('订单统计卡片在桌面端四列、超宽屏八列展示', async () => {
  const source = await readFile(new URL('../src/views/Orders.vue', import.meta.url), 'utf8')
  const statsGrid = source.match(/<el-row[^>]*class="stat-row"[^>]*>[\s\S]*?<\/el-row>/u)?.[0]

  assert.ok(statsGrid, '应找到订单统计卡片栅格')
  assert.match(statsGrid, /:lg="6"/u, '1440px 桌面宽度应每行展示四张统计卡片')
  assert.match(statsGrid, /:xl="3"/u, '1920px 以上应每行展示八张统计卡片')
  assert.doesNotMatch(statsGrid, /:lg="3"/u, '不应在桌面内容区强制一行挤入八张卡片')
})
