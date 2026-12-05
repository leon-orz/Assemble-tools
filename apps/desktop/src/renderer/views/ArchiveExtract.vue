<script setup lang="ts">
/**
 * 解压页：选择压缩包 → 目标目录 → 密码 → 进度/取消。
 *
 * 任务事件只做 UI 展示；真实状态以 tasks.get 快照为准。
 */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import type { TaskEvent } from '@assemble-tools/contracts'
import { errorMessage } from '../shared/api'

const route = useRoute()

const archivePath = ref('')
const destDir = ref('')
const password = ref('')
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
const hint = computed(() => {
  if (status.value === 'canceling') return '正在取消…'
  if (running.value) return task.value?.current ?? task.value?.message ?? '解压中…'
  if (status.value === 'done') return '解压完成'
  if (status.value === 'canceled') return '已取消'
  if (status.value === 'error') return errorMsg.value || '解压失败'
  return ''
})

function defaultDest(file: string): string {
  const stripped = file.replace(
    /\.(tar\.(?:gz|bz2|xz|zst)|tgz|tbz2|txz|tzst|7z|zip|rar|tar|gz|bz2|xz|zst|iso|cab|wim|001)$/i,
    ''
  )
  return stripped === file ? `${file}.out` : stripped
}

function applyTask(event: TaskEvent): void {
  task.value = event
  if (event.error) {
    errorMsg.value = event.error.detail
      ? `${event.error.message}\n${event.error.detail}`
      : event.error.message
  }
}

async function pickArchive(): Promise<void> {
  try {
    const result = await window.api.dialog.pickArchive()
    if (!result.ok) {
      errorMsg.value = errorMessage(result.error)
      return
    }
    if (!result.data) return
    archivePath.value = result.data
    destDir.value = defaultDest(result.data)
    task.value = null
    taskId.value = ''
    errorMsg.value = ''
  } catch (err) {
    errorMsg.value = errorMessage(err)
  }
}

async function pickDest(): Promise<void> {
  try {
    const result = await window.api.dialog.pickDir()
    if (result.ok && result.data) destDir.value = result.data
    else if (!result.ok) errorMsg.value = errorMessage(result.error)
  } catch (err) {
    errorMsg.value = errorMessage(err)
  }
}

async function startExtract(): Promise<void> {
  if (!archivePath.value || !destDir.value) {
    errorMsg.value = '请选择压缩包和目标目录'
    return
  }
  errorMsg.value = ''
  task.value = null
  taskId.value = ''
  starting.value = true
  try {
    const result = await window.api.archive.extract({
      archivePath: archivePath.value,
      destDir: destDir.value,
      password: password.value || undefined,
      overwrite: 'skip'
    })
    if (!result.ok) {
      errorMsg.value = errorMessage(result.error)
      task.value = {
        taskId: '',
        kind: 'archive.extract',
        title: '解压',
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
      kind: 'archive.extract',
      title: '解压',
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
  if (!destDir.value) return
  try {
    const result = await window.api.shell.openPath(destDir.value)
    if (!result.ok) errorMsg.value = errorMessage(result.error)
  } catch (err) {
    errorMsg.value = errorMessage(err)
  }
}

onMounted(() => {
  unsubscribe = window.api.tasks.onEvent((event) => {
    if (event.taskId === taskId.value) applyTask(event)
  })
})

watch(
  () => route.query.file,
  (file) => {
    if (typeof file !== 'string' || !file) return
    archivePath.value = file
    destDir.value = defaultDest(file)
    task.value = null
    taskId.value = ''
    errorMsg.value = ''
  },
  { immediate: true }
)

onUnmounted(() => {
  unsubscribe?.()
  unsubscribe = null
})
</script>

<template>
  <div class="page">
    <h2>解压</h2>
    <div class="form">
      <label>压缩包</label>
      <div class="row">
        <input v-model="archivePath" placeholder="拖入压缩包或点击右侧按钮选择" readonly />
        <button @click="pickArchive">选择…</button>
      </div>

      <label>解压到</label>
      <div class="row">
        <input v-model="destDir" placeholder="目标目录" />
        <button @click="pickDest">浏览…</button>
      </div>

      <label>密码（可选）</label>
      <input v-model="password" type="password" placeholder="加密压缩包的密码" />

      <div class="actions">
        <button class="primary" :disabled="running" @click="startExtract">
          {{ running ? '解压中…' : '开始解压' }}
        </button>
        <button v-if="running" @click="cancel">取消</button>
        <button v-if="status === 'done'" @click="openFolder">打开目标目录</button>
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
.form { display: flex; flex-direction: column; gap: 8px; max-width: 680px; }
label { font-size: 13px; color: #999; margin-top: 8px; }
.row { display: flex; gap: 8px; }
input {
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
input:focus { border-color: #7ab8ff; }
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
.progress-row { display: flex; align-items: center; gap: 12px; margin-top: 20px; max-width: 680px; }
.progress { flex: 1; height: 8px; background: #2a2c31; border-radius: 4px; overflow: hidden; }
.bar { height: 100%; background: #7ab8ff; transition: width 0.15s linear; }
.pct { font-size: 13px; color: #999; min-width: 44px; text-align: right; }
.msg { margin-top: 16px; font-size: 13px; white-space: pre-wrap; }
.ok { color: #6bd66b; }
.warn { color: #e6b455; }
.err { color: #e57272; }
</style>
