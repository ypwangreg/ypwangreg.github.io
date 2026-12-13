// Generative bouncing-ball trail animation & hidden-link expansion mode
;(function () {
  const FALLBACK_MAX_ITERS = 200000
  const GRAVITY = 0.25
  const FRICTION = 0.98
  const STORAGE_KEY = 'ypwangreg_clicked_eggs'
  const REQUIRED_EGGS = ['h', 'e', 'l1', 'l2', 'o', 'comma']

  let canvas, ctx, trailCanvas, trailCtx, ball
  let toggleBtn, resetBtn, colorModeBtn, collapseBtn, statusEl
  let iter = 0
  let maxIters = 0
  let maxEnergy = 1
  let colorMode = 'rainbow' // 'rainbow' | 'energy'
  let running = true
  let rafId = null

  function getClickedEggs () {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      const parsed = raw ? JSON.parse(raw) : []
      return Array.isArray(parsed) ? parsed : []
    } catch (_) {
      return []
    }
  }

  function saveClickedEggs (eggs) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(eggs))
    } catch (_) {
      // Ignore storage errors (e.g., private mode)
    }
  }

  function allEggsClicked (eggs) {
    return REQUIRED_EGGS.every(function (id) {
      return eggs.indexOf(id) !== -1
    })
  }

  function syncExpansionMode () {
    const unlocked = allEggsClicked(getClickedEggs())
    document.body.classList.toggle('expanded', unlocked)
  }

  function recordEggClick (eggId) {
    if (!eggId) return
    const eggs = getClickedEggs()
    if (eggs.indexOf(eggId) === -1) {
      eggs.push(eggId)
      saveClickedEggs(eggs)
    }
    syncExpansionMode()
  }

  function createBall () {
    return {
      bounce: 0.995,
      radius: 10,
      x: canvas.width / 2,
      y: canvas.height / 2,
      velX: (Math.random() * 15 + 5) * (Math.floor(Math.random() * 2) || -1),
      velY: (Math.random() * 15 + 5) * (Math.floor(Math.random() * 2) || -1)
    }
  }

  // Single physics step; returns true if the ball has come to rest
  function advanceBall (b) {
    // Bottom bound / floor
    if (b.y + b.radius >= canvas.height) {
      b.velY *= -b.bounce
      b.y = canvas.height - b.radius
      b.velX *= FRICTION
      if (Math.abs(b.velY) < GRAVITY) {
        b.velY = 0
      }
    }
    // Top bound / ceiling
    if (b.y - b.radius <= 0) {
      b.velY *= -b.bounce
      b.y = b.radius
      b.velX *= FRICTION
    }
    // Left bound
    if (b.x - b.radius <= 0) {
      b.velX *= -b.bounce
      b.x = b.radius
    }
    // Right bound
    if (b.x + b.radius >= canvas.width) {
      b.velX *= -b.bounce
      b.x = canvas.width - b.radius
    }

    // Clamp negligible velocities
    if (Math.abs(b.velX) < 0.01) b.velX = 0
    if (Math.abs(b.velY) < 0.01) b.velY = 0

    if (b.velX === 0 && b.velY === 0 && b.y + b.radius >= canvas.height) {
      return true
    }

    b.velY += GRAVITY
    b.x += b.velX
    b.y += b.velY
    return false
  }

  // Pre-calculate exact number of steps until the ball stops
  function computeStopSteps (sourceBall) {
    const sim = {
      bounce: sourceBall.bounce,
      radius: sourceBall.radius,
      x: sourceBall.x,
      y: sourceBall.y,
      velX: sourceBall.velX,
      velY: sourceBall.velY
    }
    let steps = 0
    while (steps < FALLBACK_MAX_ITERS) {
      steps++
      if (advanceBall(sim)) break
    }
    return steps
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

  function computeEnergy (b) {
    const height = Math.max(0, (canvas.height - b.radius) - b.y)
    const pe = GRAVITY * height
    const ke = 0.5 * (b.velX * b.velX + b.velY * b.velY)
    return pe + ke
  }

  function getTrailColor () {
    if (colorMode === 'energy') {
      const ratio = maxEnergy > 0 ? Math.min(1, Math.max(0, computeEnergy(ball) / maxEnergy)) : 0
      // High energy = red (0deg), medium = green/cyan (120deg), low = blue (240deg)
      const hue = Math.round((1 - ratio) * 240)
      return 'hsl(' + hue + ', 92%, 55%)'
    }
    const hue = (iter * 1.5) % 360
    return 'hsl(' + hue + ', 90%, 55%)'
  }

  function updateColorButton () {
    if (!colorModeBtn) return
    colorModeBtn.textContent = colorMode === 'energy' ? 'Color: Energy' : 'Color: Rainbow'
  }

  function draw () {
    // Stamp trail onto offscreen canvas
    trailCtx.beginPath()
    trailCtx.fillStyle = getTrailColor()
    trailCtx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2)
    trailCtx.fill()

    // Composite trail + bright white current ball onto visible canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(trailCanvas, 0, 0)

    ctx.beginPath()
    ctx.fillStyle = '#ffffff'
    ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2)
    ctx.fill()
  }

  function step () {
    if (!running || iter >= maxIters) {
      rafId = null
      updateStatus()
      return
    }

    iter++
    const stopped = advanceBall(ball)
    draw()

    if (stopped || iter >= maxIters) {
      iter = maxIters
      rafId = null
      updateStatus()
      return
    }

    if (iter % 10 === 0) {
      updateStatus()
    }

    if (running) {
      rafId = window.requestAnimationFrame(step)
    } else {
      rafId = null
      updateStatus()
    }
  }

  function startLoop () {
    if (rafId === null && running && iter < maxIters) {
      rafId = window.requestAnimationFrame(step)
    }
  }

  function reset () {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId)
      rafId = null
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    trailCtx.clearRect(0, 0, trailCanvas.width, trailCanvas.height)
    iter = 0
    ball = createBall()
    maxEnergy = Math.max(1, computeEnergy(ball))
    maxIters = computeStopSteps(ball)
    running = true
    updateStatus()
    startLoop()
  }

  function init () {
    syncExpansionMode()

    const eggLinks = document.querySelectorAll('.hero-title a[data-egg]')
    eggLinks.forEach(function (link) {
      const handler = function () {
        recordEggClick(link.getAttribute('data-egg'))
      }
      link.addEventListener('click', handler)
      link.addEventListener('auxclick', handler)
    })

    collapseBtn = document.getElementById('btn-collapse')
    if (collapseBtn) {
      collapseBtn.addEventListener('click', function () {
        saveClickedEggs([])
        syncExpansionMode()
      })
    }

    canvas = document.getElementById('index-screen')
    if (!canvas) return
    ctx = canvas.getContext('2d')

    canvas.width = 1200
    canvas.height = 600

    trailCanvas = document.createElement('canvas')
    trailCanvas.width = canvas.width
    trailCanvas.height = canvas.height
    trailCtx = trailCanvas.getContext('2d')

    colorModeBtn = document.getElementById('btn-color-mode')
    toggleBtn = document.getElementById('btn-toggle')
    resetBtn = document.getElementById('btn-reset')
    statusEl = document.getElementById('canvas-status')

    ball = createBall()
    maxEnergy = Math.max(1, computeEnergy(ball))
    maxIters = computeStopSteps(ball)

    if (colorModeBtn) {
      updateColorButton()
      colorModeBtn.addEventListener('click', function () {
        colorMode = colorMode === 'rainbow' ? 'energy' : 'rainbow'
        updateColorButton()
      })
    }

    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () {
        if (iter >= maxIters) return
        running = !running
        updateStatus()
        if (running) startLoop()
      })
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', reset)
    }

    canvas.addEventListener('click', function (e) {
      if (!document.body.classList.contains('expanded')) return
      const rect = canvas.getBoundingClientRect()
      const scaleX = canvas.width / rect.width
      const scaleY = canvas.height / rect.height
      const clickX = (e.clientX - rect.left) * scaleX
      const clickY = (e.clientY - rect.top) * scaleY

      ball.x = clickX
      ball.y = clickY
      ball.velX = (Math.random() * 14 + 4) * (Math.random() < 0.5 ? -1 : 1)
      ball.velY = -(Math.random() * 14 + 4)

      iter = 0
      maxEnergy = Math.max(1, computeEnergy(ball))
      maxIters = computeStopSteps(ball)
      running = true
      updateStatus()
      startLoop()
    })

    updateStatus()
    startLoop()
  }

  window.addEventListener('pageshow', syncExpansionMode)
  document.addEventListener('DOMContentLoaded', init)
})()
