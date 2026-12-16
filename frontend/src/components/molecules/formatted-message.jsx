import { useState } from 'react'
import { Check, Copy, Quote } from 'lucide-react'
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card'

const _renderInline = ({
  str,
  sources,
  setReference,
  setActiveCitation,
  enableCitations = true,
}) => {
  if (!str) return null

  const parts = str.split(
    /(\*\*\*.*?\*\*\*|\*\*.*?\*\*|`.*?`|\[\d+\]|<br\s*\/?>|&lt;br\s*\/?&gt;|(?<!\w)_[^_]+_(?!\w)|(?<!\*)\*[^*]+\*(?!\*))/gi
  )

  return parts.map((part, idx) => {
    if (!part) return null

    if (/^(<br\s*\/?>|&lt;br\s*\/?&gt;)$/i.test(part)) {
      return <br key={idx} />
    }

    if (part.startsWith('***') && part.endsWith('***') && part.length > 6) {
      return (
        <strong key={idx} className="font-semibold italic text-foreground">
          {part.slice(3, -3)}
        </strong>
      )
    }

    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      )
    }

    if (
      (part.startsWith('_') && part.endsWith('_') && part.length > 2) ||
      (part.startsWith('*') && part.endsWith('*') && part.length > 2)
    ) {
      return (
        <em key={idx} className="italic text-foreground">
          {part.slice(1, -1)}
        </em>
      )
    }

    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded border border-border/50 bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground"
        >
          {part.slice(1, -1)}
        </code>
      )
    }

    if (enableCitations && /^\[\d+\]$/.test(part)) {
      const citeNum = parseInt(part.slice(1, -1), 10)
      const citation =
        sources?.find((s) => s.index === citeNum) || sources?.[citeNum - 1]

      return (
        <HoverCard key={idx}>
          <HoverCardTrigger
            render={
              <span
                onClick={() => {
                  setActiveCitation?.(citation || { index: citeNum })
                  setReference?.(true)
                }}
                className="mx-0.5 inline-flex cursor-pointer items-center rounded border border-primary/20 bg-primary/10 px-1 py-0.2 align-baseline font-mono text-[10px] font-medium text-primary select-none"
              >
                {part}
              </span>
            }
          />
          <HoverCardContent side="top" align="start" className="w-fit">
            {citation?.document_name
              ? `${citation.document_name} (${part})`
              : `Referensi kutipan ${part}`}
          </HoverCardContent>
        </HoverCard>
      )
    }

    return part
  })
}

function MessageCodeBlock({ code, language }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = () => {
    navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="not-typeset relative my-2 overflow-hidden rounded-lg border border-border/60 bg-muted/50 font-mono text-xs">
      <div className="flex items-center justify-between border-b border-border/40 bg-muted/80 px-3 py-1.5 text-muted-foreground select-none">
        <span className="font-mono text-[11px] font-medium lowercase">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex cursor-pointer items-center gap-1.5 text-[11px] transition-colors hover:text-foreground"
        >
          {copied ? (
            <>
              <Check className="size-3 text-emerald-500" />
              <span className="font-sans text-emerald-500">Tersalin</span>
            </>
          ) : (
            <>
              <Copy className="size-3" />
              <span className="font-sans">Salin</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 leading-relaxed text-foreground">
        <code>{code}</code>
      </pre>
    </div>
  )
}

function MessageTableBlock({
  lines,
  sources,
  setReference,
  setActiveCitation,
  enableCitations = true,
}) {
  const rawRows = lines.map((line) => {
    let cleaned = line.trim()
    if (cleaned.startsWith('|')) cleaned = cleaned.replace(/^\|+/, '')
    if (cleaned.endsWith('|')) cleaned = cleaned.replace(/\|+$/, '')
    return cleaned.split('|').map((cell) => cell.trim())
  })

  const sepIdx = rawRows.findIndex(
    (row) => row.length > 0 && row.every((cell) => /^:?-+:?$/.test(cell))
  )
  let headers = null
  let bodyRows = rawRows

  if (sepIdx > 0) {
    headers = rawRows[sepIdx - 1]
    bodyRows = [...rawRows.slice(0, sepIdx - 1), ...rawRows.slice(sepIdx + 1)]
  }

  const maxCols = Math.max(
    headers ? headers.length : 0,
    ...bodyRows.map((row) => row.length),
    1
  )

  return (
    <div className="not-typeset my-2.5 overflow-x-auto rounded-lg border border-border/70 bg-card shadow-xs">
      <table className="w-full border-collapse text-left text-xs">
        {headers && headers.some(Boolean) && (
          <thead className="border-b border-border/70 bg-muted/70 font-semibold text-foreground select-none">
            <tr>
              {headers.map((header, colIdx) => (
                <th
                  key={colIdx}
                  className="border-r border-border/40 px-3 py-2 font-semibold last:border-r-0"
                >
                  {_renderInline({
                    str: header,
                    sources,
                    setReference,
                    setActiveCitation,
                    enableCitations,
                  })}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody className="divide-y divide-border/40">
          {bodyRows.map((row, rowIdx) => (
            <tr key={rowIdx} className="transition-colors hover:bg-muted/30">
              {row.map((cell, colIdx) => {
                const colSpan =
                  colIdx === row.length - 1 && row.length < maxCols
                    ? maxCols - row.length + 1
                    : 1
                return (
                  <td
                    key={colIdx}
                    colSpan={colSpan}
                    className="border-r border-border/40 px-3 py-2 align-top leading-relaxed text-foreground/90 last:border-r-0"
                  >
                    {_renderInline({
                      str: cell,
                      sources,
                      setReference,
                      setActiveCitation,
                      enableCitations,
                    })}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const HEADING_CLASSES = {
  1: 'mt-4 mb-2 border-b border-border/40 pb-1.5 text-2xl font-bold tracking-tight text-foreground first:mt-0',
  2: 'mt-3.5 mb-1.5 text-xl font-bold tracking-tight text-foreground first:mt-0',
  3: 'mt-3 mb-1 text-lg font-semibold text-foreground first:mt-0',
  4: 'mt-2.5 mb-1 text-base font-semibold text-foreground first:mt-0',
  5: 'mt-2 mb-0.5 text-sm font-semibold text-foreground first:mt-0',
  6: 'mt-2 mb-0.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground first:mt-0',
}

export function FormattedMessage({
  text,
  sources,
  setReference,
  setActiveCitation,
  enableCitations = true,
  stripComments = false,
  plainQuotes = false,
}) {
  if (!text) return null

  const normalizedText = (
    stripComments ? text.replace(/<!--[\s\S]*?-->/g, '') : text
  ).replace(/\r\n/g, '\n')

  const isTableLine = (line) => {
    const trimmed = line.trim()
    if (trimmed.startsWith('|') && trimmed.includes('|', 1)) return true
    if (trimmed.endsWith('|') && trimmed.length > 2) return true
    return false
  }

  const segments = normalizedText.split(/(```[\s\S]*?```)/g)

  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {segments.map((segment, segIdx) => {
        if (segment.startsWith('```') && segment.endsWith('```')) {
          const match = segment.match(/^```(\w*)\n?([\s\S]*?)```$/)
          const lang = match ? match[1] : ''
          const code = match ? match[2].trim() : segment.slice(3, -3).trim()
          return <MessageCodeBlock key={segIdx} language={lang} code={code} />
        }

        const paragraphs = segment.split('\n\n')

        return paragraphs.map((para, paraIdx) => {
          const lines = para.split('\n')
          const isFullQuote =
            lines.length > 0 && lines.every((l) => /^>\s?/.test(l.trim()))

          if (isFullQuote) {
            return (
              <blockquote
                key={`${segIdx}-${paraIdx}`}
                className="my-2 flex items-start gap-2.5 rounded-r-lg border-l-2 border-primary bg-muted/40 py-2 pr-3 pl-3 text-xs italic text-muted-foreground md:text-sm"
              >
                <Quote className="mt-0.5 size-3.5 shrink-0 text-primary not-italic" />
                <div className="flex-1 space-y-1 leading-relaxed not-italic">
                  {lines.map((line, lineIdx) => (
                    <p key={lineIdx} className="italic">
                      {_renderInline({
                        str: line.replace(/^>\s?/, ''),
                        sources,
                        setReference,
                        setActiveCitation,
                        enableCitations,
                      })}
                    </p>
                  ))}
                </div>
              </blockquote>
            )
          }

          const groups = []
          let currentTable = null

          for (const line of lines) {
            if (isTableLine(line)) {
              if (!currentTable) {
                currentTable = []
                groups.push({ type: 'table', lines: currentTable })
              }
              currentTable.push(line)
            } else {
              currentTable = null
              groups.push({ type: 'line', line })
            }
          }

          return (
            <div key={`${segIdx}-${paraIdx}`} className="space-y-1">
              {groups.map((group, gIdx) => {
                if (group.type === 'table') {
                  return (
                    <MessageTableBlock
                      key={`tbl-${gIdx}`}
                      lines={group.lines}
                      sources={sources}
                      setReference={setReference}
                      setActiveCitation={setActiveCitation}
                      enableCitations={enableCitations}
                    />
                  )
                }

                const line = group.line
                const trimmed = line.trim()
                if (!trimmed) return null

                const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/)
                if (headingMatch) {
                  const level = Math.min(headingMatch[1].length, 6)
                  const Tag = `h${level}`
                  return (
                    <Tag key={gIdx} className={HEADING_CLASSES[level]}>
                      {_renderInline({
                        str: headingMatch[2],
                        sources,
                        setReference,
                        setActiveCitation,
                        enableCitations,
                      })}
                    </Tag>
                  )
                }

                if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
                  return <hr key={gIdx} className="my-2.5 border-border/50" />
                }

                if (
                  /^>\s?/.test(trimmed) ||
                  (!plainQuotes &&
                    trimmed.startsWith('"') &&
                    trimmed.endsWith('"') &&
                    trimmed.length > 2)
                ) {
                  const cleanLine = trimmed.startsWith('>')
                    ? trimmed.replace(/^>\s?/, '')
                    : trimmed
                  return (
                    <blockquote
                      key={gIdx}
                      className="my-1.5 flex items-start gap-2.5 rounded-r-lg border-l-2 border-primary bg-muted/40 py-2 pr-3 pl-3 text-xs italic text-muted-foreground md:text-sm"
                    >
                      <Quote className="mt-0.5 size-3.5 shrink-0 text-primary not-italic" />
                      <div className="flex-1 leading-relaxed not-italic">
                        <span className="italic">
                          {_renderInline({
                            str: cleanLine,
                            sources,
                            setReference,
                            setActiveCitation,
                            enableCitations,
                          })}
                        </span>
                      </div>
                    </blockquote>
                  )
                }

                if (/^[-*]\s+/.test(trimmed)) {
                  const isIndented = line.search(/\S/) >= 2
                  const cleanLine = trimmed.replace(/^[-*]\s+/, '')
                  return (
                    <div
                      key={gIdx}
                      className={`flex items-start gap-2 ${isIndented ? 'pl-5' : 'pl-2'}`}
                    >
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary/70 select-none" />
                      <div className="flex-1">
                        {_renderInline({
                          str: cleanLine,
                          sources,
                          setReference,
                          setActiveCitation,
                          enableCitations,
                        })}
                      </div>
                    </div>
                  )
                }

                if (/^\d+\.\s/.test(trimmed)) {
                  const isIndented = line.search(/\S/) >= 2
                  const num = trimmed.match(/^(\d+)\./)?.[1] || `${gIdx + 1}`
                  const cleanLine = trimmed.replace(/^\d+\.\s/, '')
                  return (
                    <div
                      key={gIdx}
                      className={`flex items-start gap-2 ${isIndented ? 'pl-5' : 'pl-2'}`}
                    >
                      <span className="mt-0.5 shrink-0 font-mono text-xs font-semibold text-muted-foreground select-none">
                        {num}.
                      </span>
                      <div className="flex-1">
                        {_renderInline({
                          str: cleanLine,
                          sources,
                          setReference,
                          setActiveCitation,
                          enableCitations,
                        })}
                      </div>
                    </div>
                  )
                }

                return (
                  <p key={gIdx}>
                    {_renderInline({
                      str: line,
                      sources,
                      setReference,
                      setActiveCitation,
                      enableCitations,
                    })}
                  </p>
                )
              })}
            </div>
          )
        })
      })}
    </div>
  )
}
