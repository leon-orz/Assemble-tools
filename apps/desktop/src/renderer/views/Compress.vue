<script setup lang="ts">
/**
 * 压缩页：来源（文件/文件夹）→ 输出 → 格式/密码 → 进度/取消。
 *
 * 注意：sources 是 Vue reactive array，传给 IPC 前必须展开成纯数组。
 */
import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { ArchiveCreateFormat, TaskEvent } from '@assemble-tools/contracts'
import { errorMessage } from '../shared/api'

const sources = ref<string[]>([])
const targetPath = ref('')
const targetIsAuto = ref(true)
const format = ref<ArchiveCreateFormat>('7z')
const level = ref(5)
const password = ref('')
const encryptNames = ref(true)

const taskId = ref('')
const task = ref<TaskEvent | null>(null)
const errorMsg = ref('')
const starting = ref(false)
let unsubscribe: (() => void) | null = null

const running = computed(() => {
  const status = task.value?.status
  return starting.value || status === 'queued' || status === 'running' || status === 'canceling'
})
const percent = computed(() => task.value?.percent ?? 0)
const status = computed(() => task.value?.status ?? 'idle')
const passwordDisabled = computed(() => format.value === 'tar.gz')
const hint = computed(() => {
  if (status.value === 'canceling') return '正在取消…'
  if (running.value) return task.value?.current ?? task.value?.message ?? '压缩中…'
  if (status.value === 'done') return '压缩完成'
  if (status.value === 'canceled') return '已取消'
  if (status.value === 'error') return errorMsg.value || '压缩失败'
  return ''
})

function extForFormat(value: ArchiveCreateFormat): string {
  switch (value) {
    case '7z':
      return '.7z'
    case 'zip':
      return '.zip'
    case 'tar':
      return '.tar'
    case 'tar.gz':
      return '.tar.gz'
  }
}

function dirOf(file: string): string {
  const dir = file.replace(/[\\/][^\\/]+$/, '')
  return dir || '.'
}

function autoTarget(): void {
  if (!targetIsAuto.value) return
  const first = sources.value[0]
  if (!first) {
    targetPath.value = ''
    return
  }
  targetPath.value = `${dirOf(first)}/archive${extForFormat(format.value)}`
}

function onTargetInput(): void {
  targetIsAuto.value = false
}

function addSources(paths: string[]): void {
  const next = new Set(sources.value)
  for (const path of paths) {
    if (path) next.add(path)
  }
  sources.value = [...next]
  autoTarget()
}

function removeSource(path: string): void {
  sources.value = sources.value.filter((item) => item !== path)
  autoTarget()
}

async function addFiles(): Promise<void> {
  try {
    const result = await window.api.dialog.pickFiles({
      title: '选择要压缩的文件',
      multiple: true
    })
    if (!result.ok) {
      errorMsg.value = errorMessage(result.error)
      return
    }
    addSources(result.data)
  } catch (err) {
    errorMsg.value = errorMessage(err)
  }
}

async function addFolder(): Promise<void> {
  try {
    const result = await window.api.dialog.pickDir()
    if (!result.ok) {
      errorMsg.value = errorMessage(result.error)
      return
    }
    if (result.data) addSources([result.data])
  } catch (err) {
    errorMsg.value = errorMessage(err)
  }
}

async function pickTarget(): Promise<void> {
  try {
    const result = await window.api.dialog.saveArchive({
      title: '保存压缩包',
      defaultPath: targetPath.value || `archive${extForFormat(format.value)}`,
      filters: [{
        name: '压缩包',
        extensions: [format.value === 'tar.gz' ? 'gz' : format.value]
      }]
    })
    if (!result.ok) {
      errorMsg.value = errorMessage(result.error)
      return
    }
    if (result.data) {
      targetPath.value = result.data
      targetIsAuto.value = false
    }
  } catch (err) {
    errorMsg.value = errorMessage(err)
  }
}

function onFormatChange(): void {
  if (passwordDisabled.value) password.value = ''
  autoTarget()
}

function applyTask(event: TaskEvent): void {
  task.value = event
  if (event.error) {
    errorMsg.value = event.error.detail
      ? `${event.error.message}\n${event.error.detail}`
      : event.error.message
  }
}

async function startCompress(): Promise<void> {
  if (sources.value.length === 0) {
    errorMsg.value = '请至少选择一个文件或文件夹'
    return
  }
  if (!targetPath.value) {
    errorMsg.value = '请选择输出文件'
    return
  }
  errorMsg.value = ''
  task.value = null
  taskId.value = ''
  starting.value = true
  try {
    const result = await window.api.archive.compress({
      targetPath: targetPath.value,
      sources: [...sources.value],
      format: format.value,
      level: level.value,
      password: passwordDisabled.value ? undefined : password.value || undefined,
      encryptNames: encryptNames.value
    })
    if (!result.ok) {
      errorMsg.value = errorMessage(result.error)
      task.value = {
        taskId: '',
        kind: 'archive.compress',
        title: '压缩',
        status: 'error',
        percent: 0,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        error: result.error
      }
      return
    }
    taskId.value = result.data
    const snapshot = await window.api.tasks.get(result.data)
    if (snapshot.ok && snapshot.data) applyTask(snapshot.data)
  } catch (err) {
    errorMsg.value = errorMessage(err)
    task.value = {
      taskId: '',
      kind: 'archive.compress',
      title: '压缩',
      status: 'error',
      percent: 0,
      createdAt: Date.now(),
      updatedAt: Date.now()
    }
  } finally {
    starting.value = false
  }
}

async function cancel(): Promise<void> {
  if (!taskId.value) return
  try {
    const result = await window.api.archive.cancel(taskId.value)
    if (!result.ok) errorMsg.value = errorMessage(result.error)
  } catch (err) {
    errorMsg.value = errorMessage(err)
  }
}

async function openFolder(): Promise<void> {
  if (!targetPath.value) return
  try {
    const result = await window.api.shell.showInFolder(targetPath.value)
    if (!result.ok) errorMsg.value = errorMessage(result.error)
  } catch (err) {
    errorMsg.value = errorMessage(err)
  }
}

function onDrop(event: DragEvent): void {
  event.preventDefault()
  event.stopPropagation()
  const files = [...(event.dataTransfer?.files ?? [])]
  addSources(files.map((file) => window.api.getFilePath(file)).filter(Boolean))
}

onMounted(() => {
  unsubscribe = window.api.tasks.onEvent((event) => {
    if (event.taskId === taskId.value) applyTask(event)
  })
})

onUnmounted(() => {
  unsubscribe?.()
  unsubscribe = null
})
</script>

<template>
  <div class="page" @dragover.prevent @drop="onDrop">
    <h2>压缩</h2>
    <div class="form">
      <label>来源（文件/文件夹）</label>
      <div class="row">
        <div class="sources">
          <span v-if="sources.length === 0" class="placeholder">尚未选择，可拖入文件/文件夹</span>
          <span v-for="source in sources" :key="source" class="chip">
            {{ source.split(/[\\/]/).pop() }}
            <button class="chip-remove" title="移除" @click="removeSource(source)">×</button>
          </span>
        </div>
        <button @click="addFiles">添加文件…</button>
        <button @click="addFolder">添加文件夹…</button>
      </div>

      <label>输出文件</label>
      <div class="row">
        <input v-model="targetPath" placeholder="输出压缩包完整路径" @input="onTargetInput" />
        <button @click="pickTarget">浏览…</button>
      </div>

      <label>格式</label>
      <div class="row">
        <select v-model="format" @change="onFormatChange">
          <option value="7z">7z（推荐，支持加密文件名）</option>
          <option value="zip">zip（兼容性最好）</option>
          <option value="tar.gz">tar.gz（gzip 压缩）</option>
          <option value="tar">tar（打包，不压缩）</option>
        </select>
      </div>

      <label>压缩等级：{{ level }}</label>
      <input v-model.number="level" type="range" min="0" max="9" :disabled="format === 'tar' || format === 'tar.gz'" />

      <label>密码（可选）</label>
      <input
        v-model="password"
        type="password"
        :disabled="passwordDisabled"
        :placeholder="passwordDisabled ? 'tar.gz 不支持密码' : '留空则不加密'"
      />
      <label v-if="format === '7z' && password" class="checkbox">
        <input v-model="encryptNames" type="checkbox" /> 同时加密文件名
      </label>

      <div class="actions">
        <button class="primary" :disabled="running" @click="startCompress">
          {{ running ? '压缩中…' : '开始压缩' }}
        </button>
        <button v-if="running" @click="cancel">取消</button>
        <button v-if="status === 'done'" @click="openFolder">打开所在文件夹</button>
      </div>
    </div>

    <div v-if="running || status === 'done' || status === 'canceled'" class="progress-row">
      <div class="progress"><div class="bar" :style="{ width: percent + '%' }" /></div>
      <span class="pct">{{ percent }}%</span>
    </div>

    <p v-if="hint" class="msg" :class="{
      ok: status === 'done',
      warn: status === 'canceling' || status === 'canceled',
      err: status === 'error'
    }">{{ hint }}</p>
  </div>
</template>

<style scoped>
.page { padding: 24px 32px; overflow-y: auto; }
h2 { margin-bottom: 20px; font-size: 18px; color: #eee; }
.form { display: flex; flex-direction: column; gap: 8px; max-width: 720px; }
label { font-size: 13px; color: #999; margin-top: 8px; }
label.checkbox { display: flex; align-items: center; gap: 8px; color: #ccc; }
label.checkbox input { width: auto; }
.row { display: flex; gap: 8px; align-items: center; }
.sources {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  min-height: 38px;
  background: #2a2c31;
  border: 1px solid #3a3d44;
  border-radius: 6px;
  padding: 6px 10px;
}
.placeholder { color: #666; font-size: 13px; align-self: center; }
.chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: #3a3d44;
  border-radius: 4px;
  padding: 2px 4px 2px 8px;
  font-size: 12px;
  color: #ccc;
  max-width: 100%;
}
.chip-remove {
  border: 0;
  background: transparent;
  color: #999;
  cursor: pointer;
  padding: 0 4px;
  font-size: 14px;
  line-height: 1;
}
.chip-remove:hover { color: #fff; }
input, select {
  flex: 1;
  min-width: 0;
  background: #2a2c31;
  border: 1px solid #3a3d44;
  border-radius: 6px;
  padding: 8px 12px;
  color: #ddd;
  font-size: 13px;
  outline: none;
}
input:focus, select:focus { border-color: #7ab8ff; }
input[type='range'] { padding: 0; accent-color: #7ab8ff; }
button {
  background: #2a2c31;
  border: 1px solid #3a3d44;
  border-radius: 6px;
  padding: 8px 16px;
  color: #ddd;
  cursor: pointer;
  font-size: 13px;
}
button:hover:not(:disabled) { background: #33363c; }
button:disabled { opacity: 0.55; cursor: default; }
button.primary { background: #2b5fad; border-color: #2b5fad; }
.actions { display: flex; gap: 10px; margin-top: 16px; }
.progress-row { display: flex; align-items: center; gap: 12px; margin-top: 20px; max-width: 720px; }
.progress { flex: 1; height: 8px; background: #2a2c31; border-radius: 4px; overflow: hidden; }
.bar { height: 100%; background: #7ab8ff; transition: width 0.15s linear; }
.pct { font-size: 13px; color: #999; min-width: 44px; text-align: right; }
.msg { margin-top: 16px; font-size: 13px; white-space: pre-wrap; }
.ok { color: #6bd66b; }
.warn { color: #e6b455; }
.err { color: #e57272; }
</style>
