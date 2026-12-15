/**
 * Utility to disable element inspection, developer tools shortcuts,
 * and browser context menu (right-click) in production when enabled.
 *
 * @param {boolean} [enableInDev=true]
 * @returns {(() => void) | null}
 */
export const disableInspect = (enableInDev = true) => {
  if (!enableInDev && !import.meta.env.PROD) {
    return null
  }

  const handleContextMenu = (e) => {
    e.preventDefault()
  }

  const handleKeyDown = (e) => {
    const isCtrlOrMeta = e.ctrlKey || e.metaKey
    const isShift = e.shiftKey
    const isAlt = e.altKey
    const key = e.key ? e.key.toUpperCase() : ''
    const code = e.code || ''

    if (key === 'F12' || code === 'F12' || e.keyCode === 123) {
      e.preventDefault()
      e.stopPropagation()
      return
    }

    const blockedShiftKeys = ['M', 'I', 'J', 'C', 'K', 'E', 'S', 'D', 'P', 'Q']
    const blockedShiftCodes = [
      'KeyM', 'KeyI', 'KeyJ', 'KeyC', 'KeyK', 'KeyE', 'KeyS', 'KeyD', 'KeyP', 'KeyQ',
    ]

    if (
      isCtrlOrMeta &&
      isShift &&
      (blockedShiftKeys.includes(key) || blockedShiftCodes.includes(code))
    ) {
      e.preventDefault()
      e.stopPropagation()
      return
    }

    const macAltKeys = ['I', 'J', 'C', 'U', 'M']
    const macAltCodes = ['KeyI', 'KeyJ', 'KeyC', 'KeyU', 'KeyM']

    if (
      e.metaKey &&
      isAlt &&
      (macAltKeys.includes(key) || macAltCodes.includes(code))
    ) {
      e.preventDefault()
      e.stopPropagation()
      return
    }

    if (isCtrlOrMeta && (key === 'U' || code === 'KeyU')) {
      e.preventDefault()
      e.stopPropagation()
      return
    }

    if (isCtrlOrMeta && (key === 'S' || code === 'KeyS')) {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  document.addEventListener('contextmenu', handleContextMenu, true)
  document.addEventListener('keydown', handleKeyDown, true)

  return () => {
    document.removeEventListener('contextmenu', handleContextMenu, true)
    document.removeEventListener('keydown', handleKeyDown, true)
  }
}
