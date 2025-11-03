import { useState, useRef, useEffect } from 'react'
import { API_CONFIG } from './config'
import './styles/App.css'

const API_BASE_URL = API_CONFIG.BASE_URL
const API_KEY = API_CONFIG.API_KEY

function App() {
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const messagesEndRef = useRef(null)
  const conversationIdRef = useRef(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const sendMessage = async () => {
    if (!input.trim() || isLoading) return

    const userMessage = {
      id: Date.now(),
      role: 'user',
      content: input.trim(),
      timestamp: new Date()
    }

    setMessages(prev => [...prev, userMessage])
    setInput('')
    setIsLoading(true)

    // 创建 AI 消息占位符，用于流式更新
    const aiMessageId = Date.now() + 1
    const aiMessage = {
      id: aiMessageId,
      role: 'assistant',
      content: '',
      timestamp: new Date()
    }
    setMessages(prev => [...prev, aiMessage])

    try {
      // 构建请求体，使用 streaming 模式
      const requestBody = {
        inputs: {},
        query: userMessage.content,
        response_mode: 'streaming'
      }

      // 如果有 conversation_id，添加到请求体
      if (conversationIdRef.current) {
        requestBody.conversation_id = conversationIdRef.current
      }

      // 添加用户标识
      requestBody.user = 'default-user'

      // 使用 fetch 处理流式响应
      const response = await fetch(
        `${API_BASE_URL}/chat-messages`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${API_KEY}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(requestBody)
        }
      )

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }

      // 处理流式响应
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let fullContent = ''
      let conversationId = null
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        // 保留最后一个不完整的行
        buffer = lines.pop() || ''

        for (const line of lines) {
          if (!line.trim()) continue
          
          // 处理 SSE 格式: data: {...}
          if (line.startsWith('data: ')) {
            try {
              const jsonStr = line.slice(6).trim()
              if (!jsonStr || jsonStr === '[DONE]') continue
              
              const data = JSON.parse(jsonStr)
              console.log('收到流数据:', data)
              
              // 处理不同类型的流数据
              if (data.event === 'message' || data.event === 'agent_message') {
                // Dify 可能返回 answer 字段或者直接返回文本
                if (data.answer) {
                  fullContent += data.answer
                } else if (data.text) {
                  fullContent += data.text
                } else if (data.content) {
                  fullContent += data.content
                } else if (data.message) {
                  fullContent += data.message
                }
                
                // 实时更新消息内容
                if (fullContent) {
                  setMessages(prev => prev.map(msg => 
                    msg.id === aiMessageId 
                      ? { ...msg, content: fullContent }
                      : msg
                  ))
                }
              } else if (data.event === 'message_end' || data.event === 'message_end_event') {
                // 保存 conversation_id
                if (data.conversation_id) {
                  conversationId = data.conversation_id
                  conversationIdRef.current = conversationId
                }
                // 如果有最终答案，使用它
                if (data.answer && !fullContent) {
                  fullContent = data.answer
                }
              } else if (data.event === 'error' || data.error) {
                throw new Error(data.message || data.error || '流式响应错误')
              } else if (data.answer) {
                // 如果没有 event 字段但直接有 answer，也处理
                fullContent += data.answer
                setMessages(prev => prev.map(msg => 
                  msg.id === aiMessageId 
                    ? { ...msg, content: fullContent }
                    : msg
                ))
              }
            } catch (e) {
              // 忽略 JSON 解析错误（可能是部分数据）
              if (e.name !== 'SyntaxError') {
                console.error('解析流数据错误:', e, '原始数据:', line)
              }
            }
          } else if (line.trim()) {
            // 如果不是 SSE 格式，尝试直接解析 JSON
            try {
              const data = JSON.parse(line)
              console.log('收到非 SSE 格式数据:', data)
              if (data.answer) {
                fullContent = data.answer
                setMessages(prev => prev.map(msg => 
                  msg.id === aiMessageId 
                    ? { ...msg, content: fullContent }
                    : msg
                ))
              }
              if (data.conversation_id) {
                conversationIdRef.current = data.conversation_id
              }
            } catch (e) {
              // 忽略解析错误
            }
          }
        }
      }
      
      // 处理剩余的 buffer
      if (buffer.trim() && buffer.startsWith('data: ')) {
        try {
          const data = JSON.parse(buffer.slice(6))
          if (data.answer) fullContent += data.answer
        } catch (e) {
          console.error('解析最后缓冲区错误:', e)
        }
      }

      // 确保最终消息已更新
      setMessages(prev => prev.map(msg => 
        msg.id === aiMessageId 
          ? { ...msg, content: fullContent || '抱歉，我没有收到有效回复。', timestamp: new Date() }
          : msg
      ))

    } catch (error) {
      console.error('发送消息失败:', error)
      console.error('错误详情:', error)
      
      // 移除占位消息
      setMessages(prev => prev.filter(msg => msg.id !== aiMessageId))
      
      let errorContent = '无法连接到 AI 服务'
      if (error.message) {
        errorContent = `错误：${error.message}`
      }
      
      const errorMessage = {
        id: Date.now() + 2,
        role: 'assistant',
        content: errorContent,
        timestamp: new Date(),
        isError: true
      }
      setMessages(prev => [...prev, errorMessage])
    } finally {
      setIsLoading(false)
    }
  }

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  const clearChat = () => {
    setMessages([])
    conversationIdRef.current = null
  }

  return (
    <div className="app">
      <div className="chat-container">
        <header className="chat-header">
          <div className="header-content">
            <div className="logo">
              <div className="logo-icon">⚡</div>
              <h1>Dify AI 助手</h1>
            </div>
            <button onClick={clearChat} className="clear-btn">
              <span>🗑️</span>
              <span>清空对话</span>
            </button>
          </div>
        </header>

        <div className="messages-container">
          {messages.length === 0 ? (
            <div className="welcome-screen">
              <div className="welcome-content">
                <div className="welcome-icon">🤖</div>
                <h2>欢迎使用 Dify AI 助手</h2>
                <p>开始对话，体验智能 AI 的魅力</p>
                <div className="typing-indicator-demo">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              </div>
            </div>
          ) : (
            <div className="messages-list">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`message ${message.role} ${message.isError ? 'error' : ''}`}
                >
                  <div className="message-avatar">
                    {message.role === 'user' ? '👤' : '🤖'}
                  </div>
                  <div className="message-content">
                    <div className="message-text">
                      {message.content.split('\n').map((line, i) => (
                        <p key={i}>{line}</p>
                      ))}
                    </div>
                    <div className="message-time">
                      {message.timestamp.toLocaleTimeString('zh-CN', {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </div>
                  </div>
                </div>
              ))}
              {isLoading && (
                <div className="message assistant loading">
                  <div className="message-avatar">🤖</div>
                  <div className="message-content">
                    <div className="typing-indicator">
                      <span></span>
                      <span></span>
                      <span></span>
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        <div className="input-container">
          <div className="input-wrapper">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="输入消息... (按 Enter 发送，Shift+Enter 换行)"
              rows="1"
              className="message-input"
              disabled={isLoading}
            />
            <button
              onClick={sendMessage}
              disabled={isLoading || !input.trim()}
              className="send-button"
            >
              {isLoading ? (
                <div className="spinner"></div>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="22" y1="2" x2="11" y2="13"></line>
                  <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="background-effects">
        <div className="gradient-orb orb-1"></div>
        <div className="gradient-orb orb-2"></div>
        <div className="gradient-orb orb-3"></div>
      </div>
    </div>
  )
}

export default App

