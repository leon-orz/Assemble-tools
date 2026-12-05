/**
 * 构建期拉取 7-Zip 26.06 完整版（不参与运行时）。
 *
 * 7-Zip 官方 GitHub release 下载在部分网络不可达，这里使用 SourceForge 镜像。
 * 先下载 7zr.exe（仅 7z 解压器）作为引导，从 SFX 安装包里取出 7z.exe/7z.dll/License.txt。
 * 所有下载都校验 SHA-256。
 */
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

const INSTALLER_URL =
  'https://sourceforge.net/projects/sevenzip/files/7-Zip/26.06/7z2606-x64.exe/download'
const INSTALLER_SHA =
  '9B697F65ECC2D9B0152F5EE96D72DDE522A7827690349D9307935DACF40F42EC'
const SEVENZR_URL =
  'https://sourceforge.net/projects/sevenzip/files/7-Zip/26.06/7zr.exe/download'
const SEVENZR_SHA =
  'E80DB2DAD715A6C5ADABE292D31ED54E11F4E9B99CA349827B50573B175891BC'

const EXPECTED = {
  '7z.exe': 'DC0493429FE28136FCB177A0E77C9875CBB3B0BFF5F2F8EEBA4DF302E98CEF76',
  '7z.dll': '500DB9EB17F3C21B729BA41DD02ECFE1823DA05028C7E4BA129084CC74CC364E',
  'License.txt': '519AC0A4BDED9C18EA02E0AFB71F663D8C47373BD9FACD3AC96A79F51D77765D'
}

const root = path.resolve(import.meta.dirname, '..')
const destDir = path.join(root, 'resources', 'bin', '7zip')

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex').toUpperCase()
}

async function exists(file) {
  try {
    await readFile(file)
    return true
  } catch {
    return false
  }
}

async function download(url, file) {
  const response = await fetch(url, { redirect: 'follow' })
  if (!response.ok) throw new Error(`下载失败 ${response.status}: ${url}`)
  const buffer = Buffer.from(await response.arrayBuffer())
  await writeFile(file, buffer)
  return buffer
}

async function main() {
  const current = {}
  for (const [name, expected] of Object.entries(EXPECTED)) {
    const file = path.join(destDir, name)
    if (!(await exists(file))) break
    current[name] = sha256(await readFile(file))
    if (current[name] !== expected) break
  }
  if (Object.keys(current).length === Object.keys(EXPECTED).length) {
    console.log('7-Zip 26.06 已存在且校验通过')
    return
  }

  await mkdir(destDir, { recursive: true })
  const temp = await mkdtemp(path.join(os.tmpdir(), 'assemble-tools-7zip-'))
  try {
    const sevenZr = path.join(temp, '7zr.exe')
    const installer = path.join(temp, '7z2606-x64.exe')

    console.log('下载 7zr.exe…')
    const sevenZrBuffer = await download(SEVENZR_URL, sevenZr)
    if (sha256(sevenZrBuffer) !== SEVENZR_SHA) {
      throw new Error('7zr.exe SHA-256 校验失败')
    }

    console.log('下载 7-Zip 26.06 安装包…')
    const installerBuffer = await download(INSTALLER_URL, installer)
    if (sha256(installerBuffer) !== INSTALLER_SHA) {
      throw new Error('7-Zip 安装包 SHA-256 校验失败')
    }

    console.log('解包 7z.exe / 7z.dll / License.txt…')
    const result = spawnSync(
      sevenZr,
      ['x', installer, `-o${destDir}`, '7z.exe', '7z.dll', 'License.txt', '-y'],
      { stdio: 'inherit', windowsHide: true }
    )
    if (result.status !== 0) throw new Error(`7zr 解包失败，退出码 ${result.status}`)

    for (const [name, expected] of Object.entries(EXPECTED)) {
      const actual = sha256(await readFile(path.join(destDir, name)))
      if (actual !== expected) throw new Error(`${name} SHA-256 校验失败`)
    }

    const version = {
      name: '7-Zip',
      version: '26.06',
      variant: 'Windows x64 full',
      source: INSTALLER_URL,
      installer: '7z2606-x64.exe',
      installerSha256: INSTALLER_SHA,
      files: EXPECTED,
      license: 'LGPL-2.1+ with unRAR restriction; see License.txt'
    }
    await writeFile(
      path.join(destDir, 'version.json'),
      `${JSON.stringify(version, null, 2)}\n`,
      'utf8'
    )
    console.log('7-Zip 26.06 准备完成')
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
