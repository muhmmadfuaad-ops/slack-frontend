import { useCallback, useEffect, useMemo, useState } from 'react'
import './App.css'

const API_BASE = 'http://localhost:8000'

function App() {
  const [organizations, setOrganizations] = useState([])
  const [activeOrgId, setActiveOrgId] = useState(null)
  const [chats, setChats] = useState([])
  const [activeChatId, setActiveChatId] = useState(null)
  const [messages, setMessages] = useState([])
  const [threadParent, setThreadParent] = useState(null)
  const [threadReplies, setThreadReplies] = useState([])
  const [activeThreadTs, setActiveThreadTs] = useState(null)
  const [loadingOrg, setLoadingOrg] = useState(false)
  const [loadingChats, setLoadingChats] = useState(false)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [loadingThread, setLoadingThread] = useState(false)
  const [isChannelsOpen, setIsChannelsOpen] = useState(true)
  const [isDmsOpen, setIsDmsOpen] = useState(true)

  useEffect(() => {
    const loadOrganizations = async () => {
      setLoadingOrg(true)
      try {
        const response = await fetch(`${API_BASE}/api/organizations`)
        if (!response.ok) {
          throw new Error('Unable to load workspaces')
        }
        const data = await response.json()
        setOrganizations(data)
        setActiveOrgId((prev) => prev ?? data[0]?.id ?? null)
      } catch (error) {
        console.error('Organization fetch failed', error)
      } finally {
        setLoadingOrg(false)
      }
    }
    loadOrganizations()
  }, [])

  useEffect(() => {
    if (!activeOrgId) {
      setChats([])
      setActiveChatId(null)
      setMessages([])
      return
    }

    const loadChats = async () => {
      setLoadingChats(true)
      setMessages([])
      setActiveThreadTs(null)
      setThreadParent(null)
      setThreadReplies([])
      try {
        const response = await fetch(`${API_BASE}/api/orgs/${activeOrgId}/chats`)
        if (!response.ok) {
          throw new Error('Unable to load channels / DMs')
        }
        const data = await response.json()
        setChats(data)
        setActiveChatId((prev) => data.find((chat) => chat.id === prev)?.id ?? data[0]?.id ?? null)
      } catch (error) {
        console.error('Chat fetch failed', error)
        setChats([])
        setActiveChatId(null)
      } finally {
        setLoadingChats(false)
      }
    }

    loadChats()
  }, [activeOrgId])

  useEffect(() => {
    if (!activeChatId || !activeOrgId) {
      setMessages([])
      return
    }

    const loadMessages = async () => {
      setLoadingMessages(true)
      setMessages([])
      setThreadParent(null)
      setThreadReplies([])
      setActiveThreadTs(null)
      try {
        const response = await fetch(
          `${API_BASE}/api/chats/${activeChatId}/messages?org_id=${activeOrgId}`,
        )
        if (!response.ok) {
          throw new Error('Unable to load chat history')
        }
        const data = await response.json()
        setMessages(data)
      } catch (error) {
        console.error('Message fetch failed', error)
        setMessages([])
      } finally {
        setLoadingMessages(false)
      }
    }
    loadMessages()
  }, [activeChatId, activeOrgId])

  const loadThread = useCallback(
    async (message) => {
      if (!message || !message.reply_count || !message.thread_ts) {
        setThreadParent(null)
        setThreadReplies([])
        setActiveThreadTs(null)
        return
      }

      setLoadingThread(true)
      try {
        const response = await fetch(
          `${API_BASE}/api/chats/${message.chat_id}/thread?org_id=${activeOrgId}&thread_ts=${message.thread_ts}`,
        )
        if (!response.ok) {
          throw new Error('Unable to load thread')
        }
        const payload = await response.json()
        setThreadParent(message)
        setThreadReplies(payload.replies || [])
        setActiveThreadTs(message.thread_ts)
      } catch (error) {
        console.error('Thread load failed', error)
        setThreadParent(null)
        setThreadReplies([])
        setActiveThreadTs(null)
      } finally {
        setLoadingThread(false)
      }
    },
    [activeOrgId],
  )

  useEffect(() => {
    if (!messages.length) {
      setThreadParent(null)
      setThreadReplies([])
      setActiveThreadTs(null)
      return
    }

    const firstThread = messages.find((message) => message.reply_count > 0)
    if (firstThread) {
      loadThread(firstThread)
    } else {
      setThreadParent(null)
      setThreadReplies([])
      setActiveThreadTs(null)
    }
  }, [messages, loadThread])

  const activeChat = useMemo(
    () => chats.find((chat) => chat.id === activeChatId),
    [activeChatId, chats],
  )

  const { channels, dms } = useMemo(() => {
    const sorted = [...chats].sort((a, b) => {
      const unreadDiff = (b.unread || 0) - (a.unread || 0)
      if (unreadDiff !== 0) return unreadDiff
      return (b.lastMessageAt || '').localeCompare(a.lastMessageAt || '')
    })
    return {
      channels: sorted.filter((chat) => chat.type === 'channel'),
      dms: sorted.filter((chat) => chat.type === 'dm'),
    }
  }, [chats])

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="org-header">
          <p className="org-title">Workspaces</p>
          <div className="org-list">
            {organizations.map((org) => (
              <button
                key={org.id}
                className={`org-pill ${org.id === activeOrgId ? 'active' : ''}`}
                style={{ borderColor: org.accent }}
                onClick={() => setActiveOrgId(org.id)}
              >
                <span className="pill-initials">{org.initials}</span>
                <span>
                  <strong>{org.name}</strong>
                  <small>{org.status}</small>
                </span>
              </button>
            ))}
            {loadingOrg && <div className="empty-state">Loading workspaces…</div>}
            {!loadingOrg && organizations.length === 0 && (
              <div className="empty-state">No workspaces connected</div>
            )}
          </div>
        </div>
        <div className="chat-section">
          <div className="chat-list">
            {loadingChats && <div className="empty-state">Loading chats…</div>}

            {!loadingChats && (
              <>
                <div
                  className="chat-heading clickable"
                  onClick={() => setIsChannelsOpen((prev) => !prev)}
                >
                  <span className={`arrow ${isChannelsOpen ? 'open' : ''}`}>▶</span>
                  <span>Channels</span>
                </div>
                {isChannelsOpen &&
                  channels.map((chat) => (
                    <button
                      key={chat.id}
                      className={`chat-card ${chat.id === activeChat?.id ? 'active' : ''}`}
                      onClick={() => setActiveChatId(chat.id)}
                    >
                      <p className="chat-path">
                        <strong>{chat.path}</strong>
                      </p>
                      <p className="chat-preview">{chat.preview}</p>
                      <div className="chat-meta">
                        <span>{chat.owner}</span>
                        <span className="chat-type">Channel</span>
                        <span className="chat-time">{chat.lastMessageAt}</span>
                        {chat.unread > 0 && <span className="chat-badge">{chat.unread}</span>}
                      </div>
                    </button>
                  ))}

                <div
                  className="chat-heading clickable"
                  style={{ marginTop: '16px' }}
                  onClick={() => setIsDmsOpen((prev) => !prev)}
                >
                  <span className={`arrow ${isDmsOpen ? 'open' : ''}`}>▶</span>
                  <span>Chats</span>
                </div>
                {isDmsOpen &&
                  dms.map((chat) => (
                    <button
                      key={chat.id}
                      className={`chat-card ${chat.id === activeChat?.id ? 'active' : ''}`}
                      onClick={() => setActiveChatId(chat.id)}
                    >
                      <p className="chat-path">
                        <strong>{chat.path}</strong>
                      </p>
                      <p className="chat-preview">{chat.preview}</p>
                      <div className="chat-meta">
                        <span>{chat.owner}</span>
                        <span className="chat-type">Direct message</span>
                        <span className="chat-time">{chat.lastMessageAt}</span>
                        {chat.unread > 0 && <span className="chat-badge">{chat.unread}</span>}
                      </div>
                    </button>
                  ))}
              </>
            )}

            {!loadingChats && channels.length === 0 && dms.length === 0 && (
              <div className="empty-state">No chats available</div>
            )}
          </div>
        </div>
      </aside>

      <main className="chat-area">
        <header className="chat-header">
          <div>
            <h1>{activeChat ? activeChat.name : 'Select a chat'}</h1>
            <p className="header-path">{activeChat?.path}</p>
          </div>
          <div className="header-actions">
            <button className="ghost-btn">⭐ Star</button>
            <button className="ghost-btn">⚙️ Settings</button>
          </div>
        </header>

        <div className="chat-content">
          <section className="messages-column">
            {loadingMessages ? (
              <div className="loading-placeholder">Loading messages...</div>
            ) : (
              <>
                <div className="messages-feed">
                  {messages.length === 0 && (
                    <div className="empty-state">No messages to show yet.</div>
                  )}
                  {messages.map((message) => (
                    <article
                      key={message.id}
                      className={`message ${message.thread_ts === activeThreadTs ? 'active' : ''
                        }`}
                    >
                      <div className="avatar">{message.avatar}</div>
                      <div className="bubble">
                        <div className="message-top">
                          <strong>{message.user}</strong>
                          <span>{message.time}</span>
                        </div>
                        <p>{message.text}</p>
                        {message.attachments.length > 0 && (
                          <div className="attachment">
                            <span>Attachment</span>
                            <strong>{message.attachments.join(', ')}</strong>
                          </div>
                        )}
                        {message.reply_count > 0 && (
                          <button className="thread-trigger" onClick={() => loadThread(message)}>
                            View thread · {message.reply_count} replies
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>

                {activeChat && (
                  <div className="composer">
                    <input type="text" placeholder="Message the channel..." />
                    <div className="composer-actions">
                      <button>+</button>
                      <button>😊</button>
                      <button>📎</button>
                      <button>🎤</button>
                      <button>➤</button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>

          <aside className="thread-panel">
            <div className="thread-header">
              <h2>Thread</h2>
              <p>{threadParent ? threadParent.user : 'Select a thread'}</p>
            </div>
            <div className="thread-body">
              {loadingThread && <div className="thread-loading">Loading thread…</div>}
              {!loadingThread && !threadParent && (
                <div className="thread-empty">
                  Click “View thread” on a message to open the conversation.
                </div>
              )}
              {!loadingThread && threadParent && (
                <>
                  <div className="thread-parent-message">
                    <div className="thread-top">
                      <strong>{threadParent.user}</strong>
                      <span>{threadParent.time}</span>
                    </div>
                    <p>{threadParent.text}</p>
                  </div>
                  {threadReplies.length > 0 ? (
                    threadReplies.map((reply) => (
                      <div key={reply.id} className="thread-message">
                        <div className="thread-top">
                          <strong>{reply.user}</strong>
                          <span>{reply.time}</span>
                        </div>
                        <p>{reply.text}</p>
                      </div>
                    ))
                  ) : (
                    <div className="thread-empty">No replies yet.</div>
                  )}
                </>
              )}
            </div>
            <div className="thread-composer">
              <input type="text" placeholder="Reply in thread" />
              <button>Send</button>
            </div>
          </aside>
        </div>
      </main>
    </div>
  )
}

export default App
