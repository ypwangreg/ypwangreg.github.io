// Shared macOS-style desktop & floating window controller
;(function () {
  const win = document.querySelector('.mac-window')
  if (!win) return

  const titlebar = win.querySelector('.window-titlebar')
  const desktopArea = document.getElementById('desktop-area')
  const desktopIcon = document.getElementById('desktop-icon')
  const dockApp = document.getElementById('dock-app')
  const startBtn = document.getElementById('start-btn')
  const startMenu = document.getElementById('start-menu')
  const clockEl = document.getElementById('menubar-clock')

  const btnClose = document.getElementById('btn-close')
  const btnMinimize = document.getElementById('btn-minimize')
  const btnMaximize = document.getElementById('btn-maximize')

  let state = 'open' // 'open' | 'minimized' | 'closed'
  let isMaximized = false
  let savedBounds = null

  function emitResize () {
    window.dispatchEvent(new CustomEvent('desktop:resize', { detail: { state: state, isMaximized: isMaximized } }))
  }

  // --- Clock ---
  function updateClock () {
    if (!clockEl) return
    const now = new Date()
    clockEl.textContent = now.toLocaleTimeString([], {
      weekday: 'short',
      hour: 'numeric',
      minute: '2-digit'
    })
  }
  updateClock()
  setInterval(updateClock, 15000)

  // --- Start Menu ---
  function closeStartMenu () {
    if (!startMenu || !startBtn) return
    startMenu.hidden = true
    startBtn.setAttribute('aria-expanded', 'false')
  }

  if (startBtn && startMenu) {
    startBtn.addEventListener('click', function (e) {
      e.stopPropagation()
      const nextHidden = !startMenu.hidden
      startMenu.hidden = nextHidden
      startBtn.setAttribute('aria-expanded', String(!nextHidden))
    })

    startMenu.addEventListener('click', function (e) {
      const item = e.target.closest('[data-action]')
      if (!item) return
      const action = item.getAttribute('data-action')
      closeStartMenu()

      if (action === 'open') openWindow()
      else if (action === 'minimize') minimizeWindow()
      else if (action === 'maximize') toggleMaximize()
      else if (action === 'reset-pos') centerWindow()
    })
  }

  document.addEventListener('click', function (e) {
    if (startMenu && !startMenu.hidden && !startMenu.contains(e.target) && e.target !== startBtn) {
      closeStartMenu()
    }
    if (desktopIcon && !desktopIcon.contains(e.target)) {
      desktopIcon.classList.remove('selected')
    }
  })

  // --- Window State Management ---
  function updateDockState () {
    if (dockApp) {
      dockApp.classList.toggle('active', state !== 'closed')
    }
    window.desktopWindowState = state
  }

  function openWindow () {
    state = 'open'
    win.classList.remove('is-closed', 'is-minimized')
    if (desktopIcon) {
      desktopIcon.hidden = true
      desktopIcon.classList.remove('selected')
    }
    updateDockState()
    setTimeout(emitResize, 200)
  }

  function closeWindow () {
    state = 'closed'
    isMaximized = false
    win.classList.remove('is-maximized', 'is-minimized')
    win.classList.add('is-closed')
    if (desktopIcon) {
      desktopIcon.hidden = false
    }
    updateDockState()
  }

  function minimizeWindow () {
    if (state === 'closed') return
    state = 'minimized'
    win.classList.add('is-minimized')
    updateDockState()
  }

  function toggleMaximize () {
    if (state !== 'open') openWindow()
    if (!isMaximized) {
      savedBounds = {
        top: win.style.top,
        left: win.style.left,
        width: win.style.width,
        height: win.style.height
      }
      win.classList.add('is-maximized')
      isMaximized = true
    } else {
      win.classList.remove('is-maximized')
      if (savedBounds && savedBounds.width) {
        win.style.top = savedBounds.top
        win.style.left = savedBounds.left
        win.style.width = savedBounds.width
        win.style.height = savedBounds.height
      } else {
        centerWindow()
      }
      isMaximized = false
    }
    setTimeout(emitResize, 50)
  }

  function centerWindow () {
    if (state !== 'open') openWindow()
    if (isMaximized) {
      win.classList.remove('is-maximized')
      isMaximized = false
    }
    const areaRect = desktopArea.getBoundingClientRect()
    const w = Math.min(720, areaRect.width - 24)
    const h = Math.min(500, areaRect.height - 48)
    win.style.width = w + 'px'
    win.style.height = h + 'px'
    win.style.left = Math.max(12, Math.round((areaRect.width - w) / 2)) + 'px'
    win.style.top = Math.max(12, Math.round((areaRect.height - h) / 2) - 12) + 'px'
    emitResize()
  }

  if (btnClose) {
    btnClose.addEventListener('click', function (e) {
      e.stopPropagation()
      closeWindow()
    })
  }

  if (btnMinimize) {
    btnMinimize.addEventListener('click', function (e) {
      e.stopPropagation()
      minimizeWindow()
    })
  }

  if (btnMaximize) {
    btnMaximize.addEventListener('click', function (e) {
      e.stopPropagation()
      toggleMaximize()
    })
  }

  if (titlebar) {
    titlebar.addEventListener('dblclick', function (e) {
      if (e.target.closest('.traffic-lights')) return
      toggleMaximize()
    })
  }

  if (dockApp) {
    dockApp.addEventListener('click', function () {
      if (state === 'open') minimizeWindow()
      else openWindow()
    })
  }

  if (desktopIcon) {
    desktopIcon.addEventListener('click', function (e) {
      e.stopPropagation()
      desktopIcon.classList.add('selected')
    })

    desktopIcon.addEventListener('dblclick', function (e) {
      e.stopPropagation()
      openWindow()
    })

    desktopIcon.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        openWindow()
      }
    })
  }

  // --- Draggable Window ---
  if (titlebar && desktopArea) {
    let startX = 0
    let startY = 0
    let origLeft = 0
    let origTop = 0

    titlebar.addEventListener('mousedown', function (e) {
      if (isMaximized || e.target.closest('.traffic-lights')) return
      e.preventDefault()
      startX = e.clientX
      startY = e.clientY
      origLeft = win.offsetLeft
      origTop = win.offsetTop

      document.addEventListener('mousemove', onMouseMove)
      document.addEventListener('mouseup', onMouseUp)
    })

    function onMouseMove (e) {
      const areaRect = desktopArea.getBoundingClientRect()
      const maxTop = Math.max(0, areaRect.height - 38)
      const nextLeft = origLeft + (e.clientX - startX)
      const nextTop = Math.min(maxTop, Math.max(0, origTop + (e.clientY - startY)))

      win.style.left = nextLeft + 'px'
      win.style.top = nextTop + 'px'
    }

    function onMouseUp () {
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseup', onMouseUp)
    }
  }

  // Initialize bounds and default maximized state if requested
  centerWindow()
  if (win.getAttribute('data-default-maximized') === 'true') {
    toggleMaximize()
  }
  updateDockState()
})()
