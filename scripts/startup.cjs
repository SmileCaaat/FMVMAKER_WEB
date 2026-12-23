const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { spawnSync } = require('node:child_process')

process.chdir(path.resolve(__dirname, '..'))
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'))
const lock = read('package-lock.json')
const packages = Object.entries(lock.packages).filter(([key]) => key)
const npm = (args, cwd = '.') => spawnSync('cmd.exe', ['/d','/c','npm.cmd',...args], {cwd,stdio:'inherit'}).status === 0
const archives = new Map()
for (const [key, pkg] of packages) {
  const name = key.slice('node_modules/'.length).replaceAll('/', '-')
  const archive = path.resolve('tools/offline', name + '-' + pkg.version + '.tgz')
  if (!fs.existsSync(archive)) continue
  const digest = 'sha512-' + createHash('sha512').update(fs.readFileSync(archive)).digest('base64')
  if (digest !== pkg.integrity) throw Error('离线包校验失败，请恢复文件 ' + archive)
  archives.set(key, archive)
}
function missing(root) {
  return packages.filter(([key,pkg]) => {
    if (pkg.optional || pkg.devOptional) return false
    try {
      const dir = path.join(root,key)
      const manifest = read(path.join(dir,'package.json'))
      if (manifest.version !== pkg.version) return true
      return archives.has(key) && [manifest.main,manifest.types,manifest.module].some(file => file && !fs.existsSync(path.join(dir,file)))
    } catch { return true }
  }).map(([key]) => key)
}
function probe(root) {
  if (!fs.existsSync(path.join(root,'node_modules/.bin/vite.cmd'))) return false
  const result = spawnSync(process.execPath,['--input-type=module','-e',
    "await Promise.all(['vite','@tailwindcss/vite','three','@vitejs/plugin-react'].map(id=>import(id))); (await import('esbuild')).transformSync('1')"
  ],{cwd:root,encoding:'utf8'})
  if (result.status !== 0) console.warn(result.stderr)
  return result.status === 0
}
function repair() {
  const gaps = missing('.')
  if (!gaps.length && probe('.')) return
  console.log('需要修复的依赖数',gaps.length, gaps.slice(0,10))
  const stage = fs.mkdtempSync(path.resolve('.startup-'))
  let installed = false
  try {
    if (gaps.length && gaps.every(k=>archives.has(k) && !fs.existsSync(k))) {
      console.log('从内置包离线补齐 Three.js 及相关依赖')
      for (const key of gaps) {
        const target = path.join(stage,key)
        fs.mkdirSync(target,{recursive:true})
        const r = spawnSync('tar.exe',['-xf',archives.get(key),'-C',target,'--strip-components','1'],{stdio:'inherit'})
        if (r.status !== 0) break
        if (read(path.join(target,'package.json')).version !== lock.packages[key].version) throw Error(key)
        fs.mkdirSync(path.dirname(key),{recursive:true})
        fs.renameSync(target,key)
      }
      if (!missing('.').length && probe('.')) return
    }
    // Only the temporary lock uses file URLs. Keep the repository lock portable.
    for (const [key,file] of archives) lock.packages[key].resolved = 'file:../tools/offline/' + path.basename(file)
    fs.copyFileSync('package.json',path.join(stage,'package.json'))
    fs.writeFileSync(path.join(stage,'package-lock.json'),JSON.stringify(lock))
    const args = ['ci','--include=dev','--include=optional','--prefer-offline','--no-audit','--no-fund','--fetch-retries=1']
    if (!npm(args,stage) && !npm([...args,'--registry=https://registry.npmmirror.com'],stage)) throw Error('安装失败，请检查网络及 npm 日志。')
    if (missing(stage).length || !probe(stage)) throw Error('新依赖验证失败，保留原环境。')
    const old = path.join(stage,'previous')
    if (fs.existsSync('node_modules')) fs.renameSync('node_modules',old)
    try {
      fs.renameSync(path.join(stage,'node_modules'),'node_modules')
      installed = true
    }
    catch (error) {
      if (fs.existsSync(old)) fs.renameSync(old,'node_modules')
      throw error
    }
  } finally {
    if (installed || !fs.existsSync(path.join(stage,'previous'))) {
      fs.rmSync(stage,{recursive:true,force:true,maxRetries:2})
    } else {
      console.warn('原依赖已保留在', path.join(stage,'previous'))
    }
  }
}
function checkAssets() {
  const git = (...args) => spawnSync('git',args,{encoding:'utf8',maxBuffer:8*1024*1024})
  const list = fs.existsSync('.git') && git('lfs','ls-files','--json')
  if (!list || list.status !== 0) {
    function scan(dir) {
      for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
        const file = path.join(dir,entry.name)
        if (entry.isDirectory()) scan(file)
        if (entry.isFile() && fs.statSync(file).size < 1024 &&
            fs.readFileSync(file,'utf8').startsWith('version https://git-lfs.github.com/spec/v1')) {
          console.warn('只有 LFS 指针，缺少真实素材',file)
        }
      }
    }
    if (fs.existsSync('Project')) scan('Project')
    console.warn('无法检查 LFS 素材，请确认使用完整项目或安装 Git LFS 后从仓库启动。')
    return
  }
  const files = JSON.parse(list.stdout).files
  const incomplete = () => files.filter(f=>!fs.existsSync(f.name) || fs.statSync(f.name).size !== f.size)
  if (!incomplete().length) return
  console.log('正在补拉 Git LFS 素材…')
  const result = git('lfs','pull')
  if (result.status) console.warn(result.stderr)
  const left = incomplete()
  if (left.length) console.warn('仍有素材缺失或大小不符，相关课程可能无法播放',left.map(f=>f.name))
}
repair()
console.log('依赖检查通过，已校验内置包',archives.size)
checkAssets()
if (['player.js','player.css','board.js','board.css','bay-scene.js'].some(file=>!fs.existsSync('public/pack-template/'+file))) {
  if (!npm(['run','build:player'])) throw Error('播放器模板构建失败')
}
