<script setup lang="ts">
/**
 * 看图页：文件夹浏览、缩放/平移/旋转/适应窗口。
 *
 * 图片通过主进程读成 Buffer，再转 Blob URL；不用 file:///，
 * 避免开发态 http://localhost 页面被 Electron 拦截本地文件。
 */
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { errorMessage, unwrap } from '../shared/api'

const route = useRoute()

const viewerRef = ref<HTMLElement | null>(null)
const imgRef = ref<HTMLImageElement | null>(null)

const currentFile = ref('')
const dirFiles = ref<string[]>([])
const imageUrl = ref('')
const loading = ref(false)
const error = ref('')
const scale = ref(1)
const offsetX = ref(0)
const offsetY = ref(0)
const rotation = ref(0)
const fitMode = ref(true)
const naturalWidth = ref(0)
const naturalHeight = ref(0)

const index = computed(() => dirFiles.value.findIndex((file) => file === currentFile.value))
const fileName = computed(() => currentFile.value.split(/[\\/]/).pop() ?? '')
const zoomLabel = computed(() => `${Math.round(scale.value * 100)}%`)
const hasSiblings = computed(() => dirFiles.value.length > 1)

let objectUrl = ''
let openToken = 0
let dragging: { x: number; y: number; offsetX: number; offsetY: number } | null = null

function revokeObjectUrl(): void {
  if (objectUrl) {
    URL.revokeObjectURL(objectUrl)
    objectUrl = ''
  }
}

function resetView(): void {
  scale.value = 1
  offsetX.value = 0
  offsetY.value = 0
  rotation.value = 0
  fitMode.value = true
}

function applyFit(): void {
  const viewer = viewerRef.value
  if (!viewer || !naturalWidth.value || !naturalHeight.value) return
  const rect = viewer.getBoundingClientRect()
  const next = Math.min(1, rect.width / naturalWidth.value, rect.height / naturalHeight.value)
  scale.value = Math.max(0.01, next)
  offsetX.value = 0
  offsetY.value = 0
}

function onImageLoad(): void {
  naturalWidth.value = imgRef.value?.naturalWidth ?? 0
  naturalHeight.value = imgRef.value?.naturalHeight ?? 0
  loading.value = false
  if (fitMode.value) applyFit()
}

function onImageError(): void {
  loading.value = false
  revokeObjectUrl()
  imageUrl.value = ''
  error.value = '图片加载失败，可能是不支持的格式或文件已损坏'
}

/** 清空看图状态并释放 Blob URL（空文件夹/卸载时使用）。 */
function clearViewer(): void {
  openToken++
  revokeObjectUrl()
  currentFile.value = ''
  imageUrl.value = ''
  dirFiles.value = []
  loading.value = false
  error.value = ''
  naturalWidth.value = 0
  naturalHeight.value = 0
  resetView()
}

function dirOf(file: string): string {
  const dir = file.replace(/[\\/][^\\/]+$/, '')
  return dir || '.'
}

async function openFile(file: string): Promise<void> {
  if (!file) return
  const token = ++openToken
  revokeObjectUrl()
  imageUrl.value = ''
  loading.value = true
  error.value = ''
  currentFile.value = file
  naturalWidth.value = 0
  naturalHeight.value = 0
  resetView()

  try {
    const files = unwrap(await window.api.viewer.listDir(dirOf(file)))
    if (token === openToken) {
      const nextFiles = files.length > 0 ? files : [file]
      if (!nextFiles.includes(file)) nextFiles.unshift(file)
      dirFiles.value = nextFiles
    }
  } catch {
    if (token === openToken) dirFiles.value = [file]
  }

  try {
    const result = unwrap(await window.api.viewer.read(file))
    if (token !== openToken) return
    const bytes = new Uint8Array(result.data)
    const blob = new Blob([bytes as unknown as BlobPart], { type: result.info.mime })
    objectUrl = URL.createObjectURL(blob)
    imageUrl.value = objectUrl
    await nextTick()
  } catch (err) {
    if (token === openToken) {
      loading.value = false
      error.value = errorMessage(err)
    }
  }
}

async function pickImage(): Promise<void> {
  try {
    const result = await window.api.dialog.pickImage()
    if (result.ok && result.data) await openFile(result.data)
    else if (!result.ok) error.value = errorMessage(result.error)
  } catch (err) {
    error.value = errorMessage(err)
  }
}

async function pickFolder(): Promise<void> {
  try {
    const picked = await window.api.dialog.pickDir()
    if (!picked.ok) {
      error.value = errorMessage(picked.error)
      return
    }
    if (!picked.data) return
    const files = unwrap(await window.api.viewer.listDir(picked.data))
    if (files.length > 0) await openFile(files[0])
    else clearViewer()
  } catch (err) {
    error.value = errorMessage(err)
  }
}

async function step(delta: number): Promise<void> {
  if (dirFiles.value.length === 0) return
  const current = Math.max(0, index.value)
  const next = (current + delta + dirFiles.value.length) % dirFiles.value.length
  await openFile(dirFiles.value[next])
}

function zoomAt(deltaY: number, event?: WheelEvent): void {
  if (!imageUrl.value) return
  fitMode.value = false
  const factor = deltaY < 0 ? 1.15 : 1 / 1.15
  const previous = scale.value
  const next = Math.min(20, Math.max(0.05, previous * factor))
  const actual = next / previous

  if (event && viewerRef.value) {
    const rect = viewerRef.value.getBoundingClientRect()
    const px = event.clientX - rect.left - rect.width / 2
    const py = event.clientY - rect.top - rect.height / 2
    offsetX.value = px - (px - offsetX.value) * actual
    offsetY.value = py - (py - offsetY.value) * actual
  }
  scale.value = next
}

function onWheel(event: WheelEvent): void {
  event.preventDefault()
  zoomAt(event.deltaY, event)
}

function zoomBy(delta: number): void {
  zoomAt(delta)
}

function rotate(): void {
  if (!imageUrl.value) return
  rotation.value = (rotation.value + 90) % 360
}

function fit(): void {
  fitMode.value = true
  applyFit()
}

function actualSize(): void {
  if (!imageUrl.value) return
  fitMode.value = false
  scale.value = 1
  offsetX.value = 0
  offsetY.value = 0
}

function onPointerDown(event: PointerEvent): void {
  if (event.button !== 0) return
  const target = event.target as HTMLElement | null
  if (target?.closest('button, input, select, textarea')) return
  if (!imageUrl.value) return
  dragging = {
    x: event.clientX,
    y: event.clientY,
    offsetX: offsetX.value,
    offsetY: offsetY.value
  }
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}

function onPointerMove(event: PointerEvent): void {
  if (!dragging) return
  fitMode.value = false
  offsetX.value = dragging.offsetX + event.clientX - dragging.x
  offsetY.value = dragging.offsetY + event.clientY - dragging.y
}

function onPointerUp(event: PointerEvent): void {
  if (!dragging) return
  dragging = null
  const target = event.currentTarget as HTMLElement
  if (target.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId)
}

function onDrop(event: DragEvent): void {
  event.preventDefault()
  event.stopPropagation()
  const file = event.dataTransfer?.files[0]
  if (!file) return
  const filePath = window.api.getFilePath(file)
  if (filePath) void openFile(filePath)
}

function onKey(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null
  if (target?.matches('input, textarea, select')) return
  if (event.key === 'ArrowLeft') void step(-1)
  else if (event.key === 'ArrowRight') void step(1)
  else if (event.key === 'r' || event.key === 'R') rotate()
  else if (event.key === 'f' || event.key === 'F') fit()
  else if (event.key === '0') actualSize()
  else if (event.key === '+' || event.key === '=') zoomAt(-1)
  else if (event.key === '-') zoomAt(1)
}

function onResize(): void {
  if (fitMode.value) applyFit()
}

watch(
  () => route.query.file,
  (file) => {
    if (typeof file === 'string' && file) void openFile(file)
  },
  { immediate: true }
)

onMounted(() => {
  window.addEventListener('keydown', onKey)
  window.addEventListener('resize', onResize)
})

onUnmounted(() => {
  openToken++
  revokeObjectUrl()
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('resize', onResize)
})
</script>

<template>
  <div
    ref="viewerRef"
    class="viewer"
    @wheel="onWheel"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @dragover.prevent
    @drop="onDrop"
  >
    <div v-if="!currentFile" class="empty">
      <p>拖入图片，或</p>
      <div class="empty-actions">
        <button @click="pickImage">打开图片…</button>
        <button @click="pickFolder">打开文件夹…</button>
      </div>
    </div>

    <template v-else>
      <div class="toolbar">
        <button @click="pickImage">打开图片…</button>
        <button @click="pickFolder">打开文件夹…</button>
        <span class="divider" />
        <button :disabled="!imageUrl" @click="step(-1)">上一张</button>
        <button :disabled="!imageUrl" @click="step(1)">下一张</button>
        <button :disabled="!imageUrl" @click="fit">适应窗口</button>
        <button :disabled="!imageUrl" @click="actualSize">100%</button>
        <button :disabled="!imageUrl" @click="zoomBy(-1)">+</button>
        <button :disabled="!imageUrl" @click="zoomBy(1)">−</button>
        <button :disabled="!imageUrl" @click="rotate">旋转</button>
      </div>

      <img
        v-if="imageUrl"
        ref="imgRef"
        :src="imageUrl"
        :style="{
          transform: `translate(${offsetX}px, ${offsetY}px) rotate(${rotation}deg) scale(${scale})`
        }"
        draggable="false"
        @load="onImageLoad"
        @error="onImageError"
      />

      <div v-if="loading" class="loading">加载中…</div>
      <div v-if="error" class="error">{{ error }}</div>

      <div class="statusbar">
        <span class="name">{{ fileName }}</span>
        <span v-if="hasSiblings">{{ Math.max(0, index) + 1 }} / {{ dirFiles.length }}</span>
        <span>{{ zoomLabel }}</span>
        <span v-if="rotation">{{ rotation }}°</span>
        <span class="hint">← → 翻页 · 滚轮缩放 · 拖动平移 · R 旋转 · F 适应 · 0 原始大小</span>
      </div>
    </template>
  </div>
</template>

<style scoped>
.viewer {
  flex: 1;
  position: relative;
  overflow: hidden;
  background: #121316;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: grab;
  touch-action: none;
}
.viewer:active { cursor: grabbing; }
.viewer img {
  max-width: none;
  max-height: none;
  user-select: none;
  transform-origin: center center;
  transition: none;
  will-change: transform;
}
.empty { color: #666; font-size: 15px; text-align: center; }
.empty-actions { display: flex; gap: 12px; justify-content: center; margin-top: 16px; }
.toolbar {
  position: absolute;
  top: 12px;
  left: 12px;
  right: 12px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  z-index: 10;
}
.divider { width: 1px; height: 22px; background: #3a3d44; margin: 0 2px; }
.toolbar button,
.empty-actions button {
  background: rgba(42, 44, 49, 0.92);
  border: 1px solid #3a3d44;
  border-radius: 6px;
  padding: 6px 12px;
  color: #ccc;
  font-size: 13px;
  cursor: pointer;
}
.toolbar button:hover:not(:disabled),
.empty-actions button:hover { background: #33363c; color: #fff; }
.toolbar button:disabled { opacity: 0.4; cursor: default; }
.loading,
.error {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  padding: 10px 16px;
  border-radius: 6px;
  background: rgba(23, 24, 26, 0.92);
  font-size: 13px;
  z-index: 20;
}
.loading { color: #9aa4b2; }
.error { color: #e57272; max-width: 70%; white-space: pre-wrap; }
.statusbar {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  gap: 20px;
  padding: 6px 16px;
  background: rgba(23, 24, 26, 0.88);
  font-size: 12px;
  color: #999;
  z-index: 10;
}
.statusbar .name { color: #ccc; max-width: 32%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hint { margin-left: auto; }
</style>
