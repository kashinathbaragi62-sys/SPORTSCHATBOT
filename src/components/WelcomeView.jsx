import React from "react";
import { ChevronRight } from "lucide-react";

const ACTION_BUTTONS = [
  {
    id: "updates",
    label: "Sports Updates",
    emoji: "🏆",
    variantClass: "action-pill-blue",
    prompt:
      "Give me an engaging roundup of major tournaments and storylines across Cricket, Football, Basketball, Tennis, and Badminton.",
  },
  {
    id: "stats",
    label: "Match & Player Stats",
    emoji: "📊",
    variantClass: "action-pill-purple",
    prompt:
      "Share standout career stats and records for top sports stars across Cricket, Football, NBA, IPL, and Tennis.",
  },
  {
    id: "knowledge",
    label: "Sports Knowledge",
    emoji: "⚽",
    variantClass: "action-pill-mint",
    prompt:
      "Explain key rules, tournament formats (IPL, FIFA World Cup, Olympics), and fascinating sports records.",
  },
];

function PurpleBarChartIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="purpleBars" x1="0" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#9f7aea" />
          <stop offset="100%" stopColor="#6d28d9" />
        </linearGradient>
      </defs>
      <rect x="3" y="13" width="4.5" height="8" rx="1.6" fill="url(#purpleBars)" opacity="0.65" />
      <rect x="9.75" y="8" width="4.5" height="13" rx="1.6" fill="url(#purpleBars)" opacity="0.82" />
      <rect x="16.5" y="3" width="4.5" height="18" rx="1.6" fill="url(#purpleBars)" />
    </svg>
  );
}

export function WelcomeView({ onSelectAction }) {
  return (
    <section className="welcome-container" aria-label="Welcome to Sportify AI">
      <div className="welcome-sparkles-wrap" aria-hidden="true">
        <svg viewBox="0 0 320 58" fill="none" width="100%" height="100%">
          {/* Subtle sweeping arc above title */}
          <path
            d="M118 28 C165 4, 232 4, 272 30"
            stroke="url(#arcGrad)"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.45"
          />
          {/* Left blue four-point sparkle */}
          <path
            d="M36 10 L39.2 19.8 L49 23 L39.2 26.2 L36 36 L32.8 26.2 L23 23 L32.8 19.8 Z"
            fill="#68B5FF"
          />
          {/* Tiny blue companion sparkle */}
          <path
            d="M57 29 L58.5 33.5 L63 35 L58.5 36.5 L57 41 L55.5 36.5 L51 35 L55.5 33.5 Z"
            fill="#88C6FF"
          />
          {/* Right purple four-point sparkle */}
          <path
            d="M286 24 L288.6 31.4 L296 34 L288.6 36.6 L286 44 L283.4 36.6 L276 34 L283.4 31.4 Z"
            fill="#A679FF"
          />
          <defs>
            <linearGradient id="arcGrad" x1="118" y1="20" x2="272" y2="26" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#9ec5ff" stopOpacity="0" />
              <stop offset="50%" stopColor="#b59cff" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#9ec5ff" stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      <h1 className="welcome-title">
        Hello, <span className="welcome-title-gradient">Sports Fan!</span>{" "}
        <span role="img" aria-label="waving hand">
          👋
        </span>
      </h1>

      <p className="welcome-tagline">Your AI sports companion is here.</p>

      <div className="welcome-subtitle-wrap">
        <p className="welcome-subtitle">Ask anything about the world of sports.</p>
        <svg className="welcome-swoosh" viewBox="0 0 180 14" fill="none" aria-hidden="true">
          <path
            d="M8 10 Q90 1 172 9"
            stroke="url(#swooshGrad)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <defs>
            <linearGradient id="swooshGrad" x1="8" y1="8" x2="172" y2="8" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#c7d2fe" stopOpacity="0.1" />
              <stop offset="50%" stopColor="#a78bfa" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#93c5fd" stopOpacity="0.1" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      <div className="action-stack" role="group" aria-label="Quick sports topics">
        {ACTION_BUTTONS.map((action) => (
          <button
            key={action.id}
            type="button"
            className={`action-pill ${action.variantClass}`}
            onClick={() => onSelectAction(action.prompt)}
          >
            <span className="action-pill-left">
              <span className="action-pill-icon" aria-hidden="true">
                {action.id === "stats" ? <PurpleBarChartIcon /> : action.emoji}
              </span>
              <span className="action-pill-label">{action.label}</span>
            </span>
            <ChevronRight className="action-pill-chevron" size={20} strokeWidth={2.4} aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  );
}
