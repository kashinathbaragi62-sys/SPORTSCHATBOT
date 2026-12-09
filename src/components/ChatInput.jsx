import React, { useRef } from "react";
import { Mic, Plus } from "lucide-react";

function VoiceWaveBars() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4" y="8" width="2.5" height="8" rx="1.25" fill="currentColor" />
      <rect x="8.75" y="4" width="2.5" height="16" rx="1.25" fill="currentColor" />
      <rect x="13.5" y="6.5" width="2.5" height="11" rx="1.25" fill="currentColor" />
      <rect x="18.25" y="9" width="2.5" height="6" rx="1.25" fill="currentColor" />
    </svg>
  );
}

export function ChatInput({
  value,
  onChange,
  onSubmit,
  onAttachFiles,
  attachments,
  onRemoveAttachment,
  isListening,
  isVoiceMode,
  isSpeaking,
  onToggleMic,
  onToggleVoiceMode,
  disabled,
}) {
  const fileInputRef = useRef(null);

  function handleFormSubmit(e) {
    e.preventDefault();
    if (disabled) return;
    onSubmit();
  }

  function handleFileChange(e) {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      onAttachFiles(files);
    }
    e.target.value = "";
  }

  return (
    <div className="input-dock">
      {(attachments.length > 0 || isListening || isVoiceMode || isSpeaking) && (
        <div className="floating-status-strip">
          {isVoiceMode && (
            <span className="status-pill">
              <span className="status-pill-dot" />
              {isSpeaking ? "Voice Mode: Speaking..." : isListening ? "Voice Mode: Listening..." : "Voice Mode active"}
            </span>
          )}
          {!isVoiceMode && isListening && (
            <span className="status-pill">
              <span className="status-pill-dot" />
              Listening to microphone...
            </span>
          )}
          {attachments.map((file, idx) => (
            <span key={`${file.name}-${idx}`} className="status-pill">
              <span>{file.name}</span>
              <button
                type="button"
                className="status-pill-remove"
                onClick={() => onRemoveAttachment(idx)}
                aria-label={`Remove ${file.name}`}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      <form className="chat-input-pill" onSubmit={handleFormSubmit}>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.txt,.csv,.json,.md"
          multiple
          hidden
          onChange={handleFileChange}
        />

        <button
          type="button"
          className="attach-icon-btn"
          onClick={() => fileInputRef.current?.click()}
          aria-label="Attach sports image or file"
          title="Attach image or stats file"
        >
          <Plus size={20} strokeWidth={2.3} />
        </button>

        <input
          type="text"
          className="chat-text-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Ask anything about sports..."
          enterKeyHint="send"
          aria-label="Ask anything about sports"
        />

        <span className="input-divider" aria-hidden="true" />

        <button
          type="button"
          className={`mic-icon-btn ${isListening ? "is-listening" : ""}`}
          onClick={onToggleMic}
          aria-label={isListening ? "Stop microphone input" : "Start microphone input"}
          title={isListening ? "Stop microphone" : "Voice input"}
        >
          <Mic size={19} strokeWidth={2.2} />
        </button>

        <button
          type="button"
          className={`voice-mode-btn ${isVoiceMode ? "is-active" : ""}`}
          onClick={onToggleVoiceMode}
          aria-label={isVoiceMode ? "Exit voice mode" : "Start voice mode"}
          title={isVoiceMode ? "Stop Voice Mode" : "Voice Mode"}
        >
          <VoiceWaveBars />
        </button>
      </form>
    </div>
  );
}
