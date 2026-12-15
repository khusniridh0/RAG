import { jwtDecode } from 'jwt-decode'

export const cache = (key, value) => {
  try {
    const serialized = typeof value === 'string' ? value : JSON.stringify(value)
    localStorage.setItem(key, serialized)
  } catch {
    // ignore storage errors
  }
}

export const getCache = (key, parseJson = false) => {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    if (!parseJson) return raw
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export const clearCache = (key) => {
  try {
    localStorage.removeItem(key)
  } catch {
    // ignore storage errors
  }
}

export const authorization = () => {
  try {
    const raw = localStorage.getItem('token')
    if (!raw) return null
    try {
      const parsed = JSON.parse(raw)
      return typeof parsed === 'string' ? parsed : raw
    } catch {
      return raw
    }
  } catch {
    return null
  }
}

export const isLogin = (key) => {
  const raw = localStorage.getItem('token')
  if (!raw) return null
  try {
    let token = raw
    try {
      const parsed = JSON.parse(raw)
      if (typeof parsed === 'string') token = parsed
    } catch {
      // raw token string
    }

    const decoded = jwtDecode(token)
    if (decoded.exp && decoded.exp * 1000 < Date.now()) {
      return null
    }
    if (key) return decoded[key]
    return decoded
  } catch {
    return null
  }
}

export const setValue = (name, value) => ({ target: { name, value } })

export const groupDocumentsByCategory = (files) => {
  if (!files || !Array.isArray(files)) return {}
  return files.reduce((groups, file) => {
    const category = file.category || 'Uncategorized'
    if (!groups[category]) groups[category] = []
    groups[category].push(file)
    return groups
  }, {})
}

export const formatBytes = (bytes, decimals = 1) => {
  if (!bytes || bytes <= 0) return '0 B'
  const k = 1024
  const dm = decimals < 0 ? 0 : decimals
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`
}

/**
 * Clean Markdown, HTML breaks (<br>), citations ([1]), table pipes (|),
 * and extra whitespace into plain text for clipboard copy.
 */
export const cleanPlainText = (raw) => {
  if (!raw) return ''

  let text = raw
  text = text.replace(/<br\s*\/?>/gi, '\n')
  text = text.replace(/&lt;br\s*\/?&gt;/gi, '\n')
  text = text.replace(/&nbsp;/gi, ' ')
  text = text.replace(/&amp;/gi, '&')
  text = text.replace(/&lt;/gi, '<')
  text = text.replace(/&gt;/gi, '>')
  text = text.replace(/```[a-zA-Z0-9_-]*\n?([\s\S]*?)```/g, '$1')
  text = text.replace(/\[\d+\]/g, '')
  text = text.replace(/\*\*\*(.*?)\*\*\*/g, '$1')
  text = text.replace(/\*\*(.*?)\*\*/g, '$1')
  text = text.replace(/`([^`]+)`/g, '$1')
  text = text.replace(/(?<!\w)_([^_]+)_(?!\w)/g, '$1')
  text = text.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '$1')
  text = text.replace(/^[ \t]*[-*_]{3,}[ \t]*$/gm, '')

  const rawLines = text.split(/\r?\n/)
  const cleanedLines = []

  for (const line of rawLines) {
    let trimmed = line.trim()
    if (!trimmed) {
      cleanedLines.push('')
      continue
    }

    if (/^\|?([ \t]*:?-+:?[ \t]*\|)+[ \t]*$/.test(trimmed)) {
      continue
    }

    trimmed = trimmed.replace(/^#{1,6}\s+/, '')
    trimmed = trimmed.replace(/^>\s?/, '')

    if (trimmed.includes('|')) {
      const inner = trimmed.replace(/^\|+/, '').replace(/\|+$/, '').trim()
      const cells = inner.split('|').map((c) => c.trim()).filter(Boolean)
      trimmed = cells.join(' - ')
    }

    trimmed = trimmed.replace(/[ \t]+([,.:;?!])/g, '$1')
    trimmed = trimmed.replace(/[ \t]+/g, ' ')
    cleanedLines.push(trimmed)
  }

  text = cleanedLines.join('\n').replace(/\n{3,}/g, '\n\n')
  return text.trim()
}
