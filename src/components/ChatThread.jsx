import React, { useEffect, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Trophy } from "lucide-react";

export function ChatThread({ messages, isLoading }) {
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  return (
    <div className="chat-thread" role="log" aria-live="polite" aria-label="Conversation messages">
      {messages.map((msg) => {
        const isUser = msg.role === "user";
        return (
          <div
            key={msg.id}
            className={`message-row ${isUser ? "message-row-user" : "message-row-assistant"}`}
          >
            {!isUser && (
              <div className="assistant-avatar" aria-hidden="true">
                <Trophy size={15} strokeWidth={2.2} />
              </div>
            )}

            <div
              className={`message-bubble ${
                isUser
                  ? "message-bubble-user"
                  : msg.isError
                    ? "message-bubble-assistant message-bubble-error"
                    : "message-bubble-assistant"
              }`}
            >
              {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                <div className="message-attachments">
                  {msg.attachments.map((att, index) =>
                    att.previewUrl ? (
                      <img
                        key={`${att.name}-${index}`}
                        src={att.previewUrl}
                        alt={att.name}
                        className="message-attachment-thumb"
                      />
                    ) : (
                      <span key={`${att.name}-${index}`} className="message-attachment-chip">
                        {att.name}
                      </span>
                    )
                  )}
                </div>
              )}

              {isUser ? (
                <span>{msg.text}</span>
              ) : (
                <div className="markdown-body">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {isLoading && (
        <div className="message-row message-row-assistant">
          <div className="assistant-avatar" aria-hidden="true">
            <Trophy size={15} strokeWidth={2.2} />
          </div>
          <div className="message-bubble message-bubble-assistant" aria-label="Sportify AI is thinking">
            <div className="typing-dots">
              <span />
              <span />
              <span />
            </div>
          </div>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
}
