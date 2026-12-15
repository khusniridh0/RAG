import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Bot,
  Check,
  Copy,
  Flame,
  MessageCircleDashedIcon,
  Send,
  ThumbsDown,
  ThumbsUp,
  User,
} from 'lucide-react'
import { toast } from 'sonner'
import { ChatThinkingStatus } from '@/components/molecules/chat-thinking-status'
import { FormattedMessage } from '@/components/molecules/formatted-message'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from '@/components/ui/message-scroller'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import { useDocuments } from '@/hooks/use-documents'
import {
  clearChatHistory,
  getChatHistory,
  streamChatCompletions,
  updateMessageFeedback,
} from '@/services/chat'
import { getActiveModel } from '@/services/models'
import { cleanPlainText } from '@/utils/general'

export function ChatsPage() {
  const { documents, activeDocumentIds } = useDocuments()
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [reference, setReference] = useState(false)
  const [activeModel, setActiveModel] = useState(null)
  const [activeCitation, setActiveCitation] = useState(null)
  const [feedbackMap, setFeedbackMap] = useState({})
  const [copiedMessageId, setCopiedMessageId] = useState(null)
  const [isResetDialogOpen, setIsResetDialogOpen] = useState(false)
  const [isResetting, setIsResetting] = useState(false)
  const abortControllerRef = useRef(null)

  const handleFeedback = async (messageId, type) => {
    if (!messageId) return
    const current = feedbackMap[messageId]
    const newRating = current === type ? null : type

    setFeedbackMap((prev) => ({ ...prev, [messageId]: newRating }))

    try {
      await updateMessageFeedback(messageId, { rating: newRating })
    } catch (err) {
      setFeedbackMap((prev) => ({ ...prev, [messageId]: current }))
      console.error('Failed to update feedback:', err)
    }
  }

  const handleResetChat = async () => {
    setIsResetting(true)
    try {
      await clearChatHistory()
      setMessages([])
      setFeedbackMap({})
      toast.success('Riwayat percakapan dihapus.')
      setIsResetDialogOpen(false)
    } catch (err) {
      console.error('Failed to reset chat:', err)
      toast.error(err?.message || 'Gagal menghapus riwayat percakapan.')
    } finally {
      setIsResetting(false)
    }
  }

  useEffect(() => {
    let isMounted = true

    const initChatData = async () => {
      try {
        const [modelRes, historyRes] = await Promise.allSettled([
          getActiveModel(),
          getChatHistory({ limit: 50 }),
        ])

        if (!isMounted) return

        if (modelRes.status === 'fulfilled' && modelRes.value) {
          setActiveModel(modelRes.value)
        }

        if (
          historyRes.status === 'fulfilled' &&
          Array.isArray(historyRes.value?.messages)
        ) {
          setMessages(historyRes.value.messages)
          const initialFeedback = {}
          historyRes.value.messages.forEach((msg) => {
            if (msg.id && msg.rating) {
              initialFeedback[msg.id] = msg.rating
            }
          })
          setFeedbackMap(initialFeedback)
        }
      } catch (err) {
        console.warn('Init chat error:', err)
      }
    }

    initChatData()

    return () => {
      isMounted = false
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
    }
  }, [])

  const sendMessage = async (textToSend) => {
    const trimmed = textToSend.trim()
    if (!trimmed || isLoading || !activeModel?.is_loaded) return

    const userMessageId = `user-${Date.now()}`
    const assistantMessageId = `asst-${Date.now()}`

    const userMessage = {
      id: userMessageId,
      role: 'user',
      content: trimmed,
    }

    const assistantMessage = {
      id: assistantMessageId,
      role: 'assistant',
      content: '',
      sources: [],
    }

    const nextMessages = [...messages, userMessage]
    setMessages([...nextMessages, assistantMessage])
    setInput('')
    setIsLoading(true)

    let docFilter = null
    if (activeDocumentIds && documents) {
      if (activeDocumentIds.length === 0) {
        docFilter = []
      } else if (activeDocumentIds.length < documents.length) {
        docFilter = activeDocumentIds
      }
    }

    const controller = new AbortController()
    abortControllerRef.current = controller

    try {
      await streamChatCompletions({
        messages: nextMessages.map((m) => ({
          role: m.role,
          content: m.content || '',
        })),
        document_ids: docFilter,
        model_config_id: activeModel?.active_config_id || null,
        signal: controller.signal,
        onSources: (incomingSources) => {
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMessageId
                ? { ...msg, sources: incomingSources }
                : msg
            )
          )
        },
        onDelta: (token) => {
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMessageId
                ? { ...msg, content: (msg.content || '') + token }
                : msg
            )
          )
        },
        onDone: async (meta) => {
          setIsLoading(false)
          abortControllerRef.current = null
          const realId = meta?.message_id || meta?.id
          if (realId) {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantMessageId ? { ...msg, id: realId } : msg
              )
            )
          } else {
            try {
              const history = await getChatHistory({ limit: 50 })
              if (Array.isArray(history?.messages)) {
                setMessages(history.messages)
              }
            } catch {
              // ignore background history sync error
            }
          }
        },
        onError: (err) => {
          setIsLoading(false)
          abortControllerRef.current = null
          if (err.code === 'NO_ACTIVE_MODEL') {
            toast.error('Tidak ada model aktif yang dimuat. Silakan aktifkan model terlebih dahulu.')
          } else {
            toast.error(err.message || 'Gagal menghasilkan respons.')
          }
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMessageId && !msg.content
                ? {
                    ...msg,
                    content: `*Kesalahan: ${err.message || 'Gagal berkomunikasi dengan model'}*`,
                  }
                : msg
            )
          )
        },
      })
    } catch (err) {
      if (controller.signal.aborted) return
      setIsLoading(false)
      console.error('Stream error:', err)
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    sendMessage(input)
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (input.trim() && !isLoading && activeModel?.is_loaded) {
        sendMessage(input)
      }
    }
  }

  const activeModelName =
    activeModel?.config_name || activeModel?.loaded_model_filename
  const isModelLoaded = Boolean(activeModel?.is_loaded)

  return (
    <div className="flex h-full flex-col gap-4 px-4 md:gap-6 lg:px-6">
      <div className="scroll-fade-t mx-auto flex h-[calc(100vh-3.5rem)] min-h-0 w-full max-w-4xl flex-col">
        <div className="relative min-h-0 flex-1">
          <MessageScrollerProvider autoScroll defaultScrollPosition="end">
            <MessageScroller className="size-full">
              <MessageScrollerViewport className="px-2 pt-8 pb-6 md:px-4">
                <MessageScrollerContent aria-busy={isLoading} className="gap-6">
                  {messages.length === 0 && (
                    <Empty>
                      <EmptyHeader className="w-full max-w-xl">
                        <EmptyMedia className="size-16">
                          <MessageCircleDashedIcon className="size-10" />
                        </EmptyMedia>
                        <EmptyTitle className="mb-5 w-full text-xl font-bold">
                          Ajukan Pertanyaan Tentang Dokumen Anda
                        </EmptyTitle>
                        <EmptyDescription className="w-full text-sm">
                          Ajukan pertanyaan, minta ringkasan, atau gali wawasan dari
                          dokumen yang sudah diindeks. Sitasi akan direferensikan
                          secara otomatis.
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  )}

                  {messages.map((message) => {
                    const isUser = message.role === 'user'
                    return (
                      <MessageScrollerItem
                        key={message.id}
                        messageId={message.id}
                        scrollAnchor={!isUser}
                        className="w-full"
                      >
                        <div
                          className={`flex items-start gap-3 ${
                            isUser ? 'flex-row-reverse' : 'flex-row'
                          }`}
                        >
                          <div
                            className={`flex size-8 shrink-0 items-center justify-center rounded-full text-xs shadow-xs ${
                              isUser
                                ? 'bg-primary text-primary-foreground'
                                : 'border border-border bg-muted text-foreground'
                            }`}
                          >
                            {isUser ? (
                              <User className="size-4" />
                            ) : (
                              <Bot className="size-4 text-primary" />
                            )}
                          </div>

                          <div
                            className={`flex max-w-[85%] flex-col gap-1.5 md:max-w-[78%] ${
                              isUser ? 'items-end' : 'items-start'
                            }`}
                          >
                            <div
                              className={`rounded-2xl px-4 py-3 shadow-xs ${
                                isUser
                                  ? 'rounded-tr-xs bg-primary text-sm text-primary-foreground'
                                  : 'rounded-tl-xs border border-border/70 bg-card text-card-foreground'
                              }`}
                            >
                              {!isUser && !message.content && isLoading ? (
                                <ChatThinkingStatus
                                  modelName={activeModelName}
                                  sourcesCount={message.sources?.length || 0}
                                />
                              ) : isUser ? (
                                <p className="leading-relaxed whitespace-pre-wrap">
                                  {message.content}
                                </p>
                              ) : (
                                <>
                                  <FormattedMessage
                                    text={message.content}
                                    sources={message.sources}
                                    setReference={setReference}
                                    setActiveCitation={setActiveCitation}
                                  />

                                  <div className="mt-2 flex items-center justify-end gap-1.5">
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      onClick={() =>
                                        handleFeedback(message.id, 'dislike')
                                      }
                                      title="Tidak suka jawaban"
                                      className={`group relative cursor-pointer transition-colors ${
                                        feedbackMap[message.id] === 'dislike'
                                          ? 'bg-rose-500/15 text-rose-500 hover:bg-rose-500/25 hover:text-rose-500'
                                          : 'text-muted-foreground hover:text-foreground'
                                      }`}
                                    >
                                      <span className="absolute inline-flex h-full w-full rounded-lg bg-muted opacity-0 group-hover:animate-ping group-hover:opacity-75" />
                                      <ThumbsDown className="size-3.5" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      onClick={() =>
                                        handleFeedback(message.id, 'like')
                                      }
                                      title="Suka jawaban"
                                      className={`group relative cursor-pointer transition-colors ${
                                        feedbackMap[message.id] === 'like'
                                          ? 'bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 hover:text-emerald-500'
                                          : 'text-muted-foreground hover:text-foreground'
                                      }`}
                                    >
                                      <span className="absolute inline-flex h-full w-full rounded-lg bg-muted opacity-0 group-hover:animate-ping group-hover:opacity-75" />
                                      <ThumbsUp className="size-3.5" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="group relative cursor-pointer text-muted-foreground hover:text-foreground"
                                      title="Salin pesan"
                                      onClick={() => {
                                        const cleanText = cleanPlainText(
                                          message.content
                                        )
                                        navigator.clipboard.writeText(cleanText)
                                        setCopiedMessageId(message.id)
                                        setTimeout(
                                          () => setCopiedMessageId(null),
                                          1500
                                        )
                                      }}
                                    >
                                      <span className="absolute inline-flex h-full w-full rounded-lg bg-muted opacity-0 group-hover:animate-ping group-hover:opacity-75" />
                                      {copiedMessageId === message.id ? (
                                        <Check className="size-3.5 text-emerald-500" />
                                      ) : (
                                        <Copy className="size-3.5" />
                                      )}
                                    </Button>
                                  </div>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </MessageScrollerItem>
                    )
                  })}
                </MessageScrollerContent>
              </MessageScrollerViewport>
              <MessageScrollerButton />
            </MessageScroller>
          </MessageScrollerProvider>
        </div>

        <form onSubmit={handleSubmit} className="shrink-0">
          <div className="rounded-2xl border border-border">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                isModelLoaded
                  ? 'Ajukan pertanyaan tentang dokumen Anda...'
                  : 'Silakan muat konfigurasi model di menu Model untuk mulai mengobrol...'
              }
              className="max-h-32 min-h-[44px] w-full resize-none border-0 px-4 pt-3 pb-2 text-sm shadow-none focus-visible:ring-0"
              rows={1}
            />
            <div className="flex items-center justify-between gap-2 rounded-b-2xl bg-input/30 px-4 py-2">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted-foreground">
                {isModelLoaded ? (
                  <>
                    <span className="size-2 shrink-0 animate-pulse rounded-full bg-primary" />
                    <span className="max-w-[240px] truncate font-medium text-foreground">
                      {activeModelName || 'Model Aktif'}
                    </span>
                    <Badge
                      variant="secondary"
                      className="h-4 px-1.5 py-0 font-mono text-[10px] font-normal"
                    >
                      Lokal
                    </Badge>
                  </>
                ) : (
                  <Link
                    to="/model"
                    className="flex items-center gap-1.5 text-amber-500 transition-colors hover:text-amber-600"
                    title="Klik untuk membuka halaman Model dan memuat model"
                  >
                    <AlertTriangle className="size-3.5 shrink-0" />
                    <span className="underline underline-offset-2">
                      Pilih Model
                    </span>
                  </Link>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {messages.length > 0 && (
                  <Button
                    type="button"
                    size="icon"
                    disabled={isLoading || isResetting}
                    onClick={() => setIsResetDialogOpen(true)}
                    title="Atur ulang percakapan"
                    className="cursor-pointer gap-1.5 rounded-full border-amber-500 bg-amber-500/20 text-amber-500 hover:border-amber-600 hover:bg-amber-600/20 hover:text-amber-600"
                  >
                    <Flame className="size-3.5" />
                  </Button>
                )}
                <Button
                  type="submit"
                  disabled={!input.trim() || isLoading || !isModelLoaded}
                  className="gap-1.5 rounded-full px-3"
                >
                  <Send className="size-3.5" />
                  <span>Kirim</span>
                </Button>
              </div>
            </div>
          </div>
        </form>
      </div>

      <Drawer swipeDirection="right" open={reference} onOpenChange={setReference}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>
              {activeCitation?.index
                ? `Referensi [${activeCitation.index}]`
                : 'Referensi'}
            </DrawerTitle>
            <DrawerDescription>{activeCitation?.document_name}</DrawerDescription>
          </DrawerHeader>
          <Separator className="mt-3" />
          <div className="overflow-y-auto p-4 text-sm leading-relaxed whitespace-pre-wrap">
            <FormattedMessage text={activeCitation?.snippet} />
          </div>
        </DrawerContent>
      </Drawer>

      <AlertDialog open={isResetDialogOpen} onOpenChange={setIsResetDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Atur Ulang Percakapan?</AlertDialogTitle>
            <AlertDialogDescription>
              Tindakan ini akan menghapus riwayat obrolan Anda saat ini dan
              memulai percakapan baru.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isResetting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isResetting}
              onClick={handleResetChat}
            >
              {isResetting ? 'Menghapus...' : 'Atur Ulang Percakapan'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
