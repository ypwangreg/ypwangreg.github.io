import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

const BOX_W = 12
const BOX_H = 6
const BOX_D = 8
const BALL_RADIUS = 0.14
const TRAIL_SIZE = 0.22
const GRAVITY = 0.008
const FRICTION = 0.98
const BOUNCE = 0.995
const FALLBACK_MAX_ITERS = 200000

const viewport = document.getElementById('o-viewport')
const statusEl = document.getElementById('hud-status')
const colorModeBtn = document.getElementById('btn-color-mode')
const toggleBtn = document.getElementById('btn-toggle')
const resetBtn = document.getElementById('btn-reset')

// --- Three.js Scene Setup ---
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x060911)

const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(11, 7.5, 13)

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
viewport.appendChild(renderer.domElement)

const controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true
controls.target.set(0, BOX_H / 2, 0)
controls.update()

// Lighting
scene.add(new THREE.AmbientLight(0xffffff, 0.55))
const dirLight = new THREE.DirectionalLight(0xffffff, 1.1)
dirLight.position.set(8, 14, 10)
scene.add(dirLight)

// Bounding Box & Floor Grid
const boxGeo = new THREE.BoxGeometry(BOX_W, BOX_H, BOX_D)
const edgesGeo = new THREE.EdgesGeometry(boxGeo)
const edgesMat = new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.75 })
const boxWireframe = new THREE.LineSegments(edgesGeo, edgesMat)
boxWireframe.position.set(0, BOX_H / 2, 0)
scene.add(boxWireframe)

const grid = new THREE.GridHelper(Math.max(BOX_W, BOX_D), 12, 0x38bdf8, 0x1e293b)
grid.position.y = 0
scene.add(grid)

// White 3D Ball
const ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 28, 28)
const ballMat = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  emissive: 0x222222,
  roughness: 0.25,
  metalness: 0.1
})
const ballMesh = new THREE.Mesh(ballGeo, ballMat)
scene.add(ballMesh)

// Thick circular 3D Trail (pre-allocated Points buffer; WebGL LineBasicMaterial is 1px-limited)
function createCircleTexture () {
  const c = document.createElement('canvas')
  c.width = 32
  c.height = 32
  const g = c.getContext('2d')
  g.beginPath()
  g.arc(16, 16, 14, 0, Math.PI * 2)
  g.fillStyle = '#ffffff'
  g.fill()
  const tex = new THREE.CanvasTexture(c)
  return tex
}

let positions = new Float32Array(FALLBACK_MAX_ITERS * 3)
let colors = new Float32Array(FALLBACK_MAX_ITERS * 3)
const trailGeo = new THREE.BufferGeometry()
trailGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
trailGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
trailGeo.setDrawRange(0, 0)

const trailMat = new THREE.PointsMaterial({
  size: TRAIL_SIZE,
  sizeAttenuation: true,
  vertexColors: true,
  map: createCircleTexture(),
  alphaTest: 0.5,
  transparent: false
})
const trailLine = new THREE.Points(trailGeo, trailMat)
trailLine.frustumCulled = false
scene.add(trailLine)

// --- Physics & Simulation ---
let ball
let iter = 0
let maxIters = 0
let maxEnergy = 1
let colorMode = 'rainbow' // 'rainbow' | 'energy'
let running = true

function createBall () {
  const randVel = function () {
    return (Math.random() * 0.14 + 0.06) * (Math.random() < 0.5 ? -1 : 1)
  }
  return {
    x: 0,
    y: BOX_H / 2,
    z: 0,
    velX: randVel(),
    velY: randVel(),
    velZ: randVel()
  }
}

function advanceBall (b) {
  const halfW = BOX_W / 2
  const halfD = BOX_D / 2

  // Floor (y = 0)
  if (b.y - BALL_RADIUS <= 0) {
    b.velY *= -BOUNCE
    b.y = BALL_RADIUS
    b.velX *= FRICTION
    b.velZ *= FRICTION
    if (Math.abs(b.velY) < GRAVITY) {
      b.velY = 0
    }
  }
  // Ceiling (y = BOX_H)
  if (b.y + BALL_RADIUS >= BOX_H) {
    b.velY *= -BOUNCE
    b.y = BOX_H - BALL_RADIUS
    b.velX *= FRICTION
    b.velZ *= FRICTION
  }
  // X walls
  if (b.x - BALL_RADIUS <= -halfW) {
    b.velX *= -BOUNCE
    b.x = -halfW + BALL_RADIUS
  }
  if (b.x + BALL_RADIUS >= halfW) {
    b.velX *= -BOUNCE
    b.x = halfW - BALL_RADIUS
  }
  // Z walls
  if (b.z - BALL_RADIUS <= -halfD) {
    b.velZ *= -BOUNCE
    b.z = -halfD + BALL_RADIUS
  }
  if (b.z + BALL_RADIUS >= halfD) {
    b.velZ *= -BOUNCE
    b.z = halfD - BALL_RADIUS
  }

  if (Math.abs(b.velX) < 0.001) b.velX = 0
  if (Math.abs(b.velY) < 0.001) b.velY = 0
  if (Math.abs(b.velZ) < 0.001) b.velZ = 0

  if (b.velX === 0 && b.velY === 0 && b.velZ === 0 && b.y - BALL_RADIUS <= 0) {
    return true
  }

  b.velY -= GRAVITY
  b.x += b.velX
  b.y += b.velY
  b.z += b.velZ
  return false
}

function computeStopSteps (sourceBall) {
  const sim = Object.assign({}, sourceBall)
  let steps = 0
  while (steps < FALLBACK_MAX_ITERS) {
    steps++
    if (advanceBall(sim)) break
  }
  return steps
}

function computeEnergy (b) {
  const height = Math.max(0, b.y - BALL_RADIUS)
  const pe = GRAVITY * height
  const ke = 0.5 * (b.velX * b.velX + b.velY * b.velY + b.velZ * b.velZ)
  return pe + ke
}

const tempColor = new THREE.Color()
function getStepColor () {
  if (colorMode === 'energy') {
    const ratio = maxEnergy > 0 ? Math.min(1, Math.max(0, computeEnergy(ball) / maxEnergy)) : 0
    const hue = ((1 - ratio) * 240) / 360
    tempColor.setHSL(hue, 0.92, 0.55)
  } else {
    const hue = ((iter * 1.5) % 360) / 360
    tempColor.setHSL(hue, 0.9, 0.55)
  }
  return tempColor
}

function recordTrailPoint (idx) {
  const offset = idx * 3
  positions[offset] = ball.x
  positions[offset + 1] = ball.y
  positions[offset + 2] = ball.z

  const c = getStepColor()
  colors[offset] = c.r
  colors[offset + 1] = c.g
  colors[offset + 2] = c.b

  trailGeo.attributes.position.needsUpdate = true
  trailGeo.attributes.color.needsUpdate = true
  trailGeo.setDrawRange(0, idx + 1)
}

function updateStatus () {
  if (!statusEl) return
  const done = iter >= maxIters
  const state = done ? 'Complete' : (running ? 'Running' : 'Paused')
  statusEl.textContent = state + ' · ' + iter + ' / ' + maxIters
  if (toggleBtn) {
    toggleBtn.textContent = running ? 'Pause' : 'Resume'
    toggleBtn.disabled = done
  }
}

function resetSim () {
  iter = 0
  ball = createBall()
  maxEnergy = Math.max(0.0001, computeEnergy(ball))
  maxIters = computeStopSteps(ball)
  trailGeo.setDrawRange(0, 0)
  recordTrailPoint(0)
  ballMesh.position.set(ball.x, ball.y, ball.z)
  running = true
  updateStatus()
}

function resizeRenderer () {
  const w = viewport.clientWidth || 720
  const h = viewport.clientHeight || 462
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  renderer.setSize(w, h)
}

colorModeBtn.addEventListener('click', function () {
  colorMode = colorMode === 'rainbow' ? 'energy' : 'rainbow'
  colorModeBtn.textContent = colorMode === 'energy' ? 'Color: Energy' : 'Color: Rainbow'
})

toggleBtn.addEventListener('click', function () {
  if (iter >= maxIters) return
  running = !running
  updateStatus()
})

resetBtn.addEventListener('click', resetSim)

window.addEventListener('resize', resizeRenderer)
window.addEventListener('desktop:resize', resizeRenderer)

function animate () {
  window.requestAnimationFrame(animate)

  if (window.desktopWindowState && window.desktopWindowState !== 'open') return

  if (running && iter < maxIters) {
    iter++
    const stopped = advanceBall(ball)
    ballMesh.position.set(ball.x, ball.y, ball.z)
    if (iter < FALLBACK_MAX_ITERS) {
      recordTrailPoint(iter)
    }
    if (stopped || iter >= maxIters) {
      iter = maxIters
      running = false
      updateStatus()
    } else if (iter % 10 === 0) {
      updateStatus()
    }
  }

  controls.update()
  renderer.render(scene, camera)
}

resizeRenderer()
resetSim()
animate()
