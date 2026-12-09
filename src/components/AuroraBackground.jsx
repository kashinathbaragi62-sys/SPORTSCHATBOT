import React from "react";

export function AuroraBackground() {
  return (
    <div className="aurora-bg" aria-hidden="true">
      {/* Top-left dreamy pastel lavender & blue wave */}
      <svg className="aurora-wave-top" viewBox="0 0 600 500" fill="none" preserveAspectRatio="none">
        <defs>
          <linearGradient id="topWaveA" x1="0" y1="0" x2="520" y2="420" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#99baff" stopOpacity="0.6" />
            <stop offset="48%" stopColor="#ceb4ff" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="topWaveB" x1="20" y1="0" x2="450" y2="340" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#e5c8ff" stopOpacity="0.58" />
            <stop offset="55%" stopColor="#b8d5ff" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M0 0 H470 C400 135, 310 215, 195 270 C105 314, 48 370, 0 430 Z"
          fill="url(#topWaveA)"
        />
        <path
          d="M0 0 H355 C305 110, 235 170, 145 215 C78 248, 32 290, 0 345 Z"
          fill="url(#topWaveB)"
        />
      </svg>

      <div className="aurora-glow-top-right" />
      <div className="aurora-glow-bottom-left" />

      {/* Bottom-right flowing pastel blue & lavender wave */}
      <svg className="aurora-wave-bottom" viewBox="0 0 800 400" fill="none" preserveAspectRatio="none">
        <defs>
          <linearGradient id="bottomWaveA" x1="800" y1="40" x2="180" y2="380" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#89c4ff" stopOpacity="0.58" />
            <stop offset="50%" stopColor="#bfa8ff" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="bottomWaveB" x1="780" y1="120" x2="240" y2="390" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#a6d2ff" stopOpacity="0.48" />
            <stop offset="55%" stopColor="#e6c4ff" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M800 400 V70 C715 160, 625 225, 490 262 C335 304, 195 335, 65 400 Z"
          fill="url(#bottomWaveA)"
        />
        <path
          d="M800 400 V155 C710 230, 595 278, 455 312 C320 345, 225 365, 130 400 Z"
          fill="url(#bottomWaveB)"
        />
      </svg>
    </div>
  );
}
