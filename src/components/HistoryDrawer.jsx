import React from "react";
import { MessageSquare, Plus, Trash2, X } from "lucide-react";

function formatTimestamp(ts) {
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function HistoryDrawer({
  isOpen,
  onClose,
  conversations,
  activeId,
  onNewChat,
  onSelectConversation,
  onDeleteConversation,
  autoSpeak,
  onToggleAutoSpeak,
}) {
  if (!isOpen) return null;

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} aria-hidden="true" />
      <aside className="history-drawer" aria-label="Conversation history">
        <div className="drawer-header">
          <span className="drawer-title">Sportify AI Chats</span>
          <button
            type="button"
            className="drawer-close-btn"
            onClick={onClose}
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        <button type="button" className="new-chat-btn" onClick={onNewChat}>
          <Plus size={18} strokeWidth={2.4} />
          <span>New Sports Chat</span>
        </button>

        <div className="drawer-section-label">Conversation History</div>

        <div className="history-list">
          {conversations.length === 0 ? (
            <div style={{ padding: "12px 8px", fontSize: "0.86rem", color: "#6f7694" }}>
              No saved chats yet. Start asking about Cricket, Football, Basketball, Tennis, IPL, or the Olympics!
            </div>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                className={`history-item ${conv.id === activeId ? "is-active" : ""}`}
                role="button"
                tabIndex={0}
                onClick={() => onSelectConversation(conv.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectConversation(conv.id);
                  }
                }}
              >
                <MessageSquare size={16} color="#5e72eb" style={{ flexShrink: 0 }} />
                <div className="history-item-meta">
                  <div className="history-item-title">{conv.title || "New Sports Chat"}</div>
                  <div className="history-item-time">{formatTimestamp(conv.updatedAt)}</div>
                </div>
                <button
                  type="button"
                  className="history-delete-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteConversation(conv.id);
                  }}
                  aria-label={`Delete ${conv.title || "chat"}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="drawer-footer">
          <span>Read replies aloud in Voice Mode</span>
          <button
            type="button"
            className={`toggle-switch ${autoSpeak ? "is-on" : ""}`}
            onClick={onToggleAutoSpeak}
            aria-pressed={autoSpeak}
            aria-label="Toggle read replies aloud in Voice Mode"
          />
        </div>
      </aside>
    </>
  );
}
