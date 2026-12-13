// Particle orbit canvas animation inside the H window
;(function () {
  const canvas = document.getElementById('h-screen')
  if (!canvas) return
  const context = canvas.getContext('2d')

  const cursor = { x: 340, y: 220 }
  const particlesArray = []

  function generateColor () {
    const hexSet = '0123456789ABCDEF'
    let color = '#'
    for (let i = 0; i < 6; i++) {
      color += hexSet[Math.floor(Math.random() * 16)]
    }
    return color
  }

  function Particle (x, y, width, strokeColor, rotateSpeed) {
    this.x = x
    this.y = y
    this.particleTrailWidth = width
    this.strokeColor = strokeColor
    this.theta = Math.random() * Math.PI * 2
    this.rotateSpeed = rotateSpeed
    this.t = Math.random() * 140

    this.rotate = function () {
      const ls = { x: this.x, y: this.y }
      this.theta += this.rotateSpeed
      this.x = cursor.x + Math.cos(this.theta) * this.t
      this.y = cursor.y + Math.sin(this.theta) * this.t
      context.beginPath()
      context.lineWidth = this.particleTrailWidth
      context.strokeStyle = this.strokeColor
      context.moveTo(ls.x, ls.y)
      context.lineTo(this.x, this.y)
      context.stroke()
    }
  }

  function setSize () {
    const bodyEl = canvas.parentElement
    if (!bodyEl) return
    const w = bodyEl.clientWidth || 720
    const h = bodyEl.clientHeight || 462
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
      cursor.x = w / 2
      cursor.y = h / 2
    }
    context.globalAlpha = 0.5
  }

  function generateParticles (amount) {
    for (let i = 0; i < amount; i++) {
      particlesArray.push(
        new Particle(cursor.x, cursor.y, 4, generateColor(), 0.02)
      )
    }
  }

  function updateCursor (clientX, clientY) {
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    cursor.x = clientX - rect.left
    cursor.y = clientY - rect.top
  }

  window.addEventListener('mousemove', function (e) {
    if (window.desktopWindowState === 'open') {
      updateCursor(e.clientX, e.clientY)
    }
  })

  canvas.addEventListener(
    'touchmove',
    function (e) {
      e.preventDefault()
      if (e.touches[0]) updateCursor(e.touches[0].clientX, e.touches[0].clientY)
    },
    { passive: false }
  )

  window.addEventListener('resize', setSize)
  window.addEventListener('desktop:resize', setSize)

  function anim () {
    window.requestAnimationFrame(anim)
    if (window.desktopWindowState && window.desktopWindowState !== 'open') return

    context.fillStyle = 'rgba(0, 0, 0, 0.05)'
    context.fillRect(0, 0, canvas.width, canvas.height)
    particlesArray.forEach(function (particle) {
      particle.rotate()
    })
  }

  setSize()
  generateParticles(101)
  anim()
})()
