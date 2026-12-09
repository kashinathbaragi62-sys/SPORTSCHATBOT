import React from "react";
import { Menu, Trophy } from "lucide-react";

export function TopNav({ onOpenHistory, onGoHome }) {
  return (
    <header className="top-nav">
      <button
        type="button"
        className="glass-circle-btn"
        onClick={onOpenHistory}
        aria-label="Open conversation history menu"
        title="Conversation history"
      >
        <Menu size={20} strokeWidth={2.3} />
      </button>

      <button
        type="button"
        className="brand-pill"
        onClick={onGoHome}
        aria-label="Sportify AI home"
        title="Sportify AI"
      >
        <span className="brand-icon-badge" aria-hidden="true">
          <Trophy size={16} strokeWidth={2.2} />
        </span>
        <span className="brand-name">
          Sportify <span className="brand-name-accent">AI</span>
        </span>
      </button>
    </header>
  );
}
