import React, { useEffect } from "react";
import { loadingTracker } from "../utils/loadingTracker";

const SIZE_MAP = {
  sm: { box: 44, logo: 30, stroke: 2.25 },
  md: { box: 60, logo: 42, stroke: 2.5 },
  lg: { box: 74, logo: 52, stroke: 2.75 },
};

/**
 * Reusable WFC Enterprises branded loader:
 * Static circular /logo.jpeg in the center surrounded by a smooth rotating
 * red-and-black circular ring.
 */
export const WfcLoader = ({ size = "md", label = "", dark = false, className = "" }) => {
  const { box, logo, stroke } = SIZE_MAP[size] || SIZE_MAP.md;
  const radius = (box - stroke * 2) / 2;
  const circumference = 2 * Math.PI * radius;

  return (
    <div
      className={`inline-flex flex-col items-center justify-center gap-2.5 select-none wfc-fade-in ${className}`}
      role="status"
      aria-live="polite"
      aria-label={label || "Loading"}
    >
      <div
        className="relative flex items-center justify-center flex-shrink-0"
        style={{ width: box, height: box }}
      >
        {/* Smoothly rotating thin circular ring */}
        <svg
          width={box}
          height={box}
          viewBox={`0 0 ${box} ${box}`}
          className="absolute inset-0 wfc-ring-spin"
          aria-hidden="true"
        >
          {/* Base circular track */}
          <circle
            cx={box / 2}
            cy={box / 2}
            r={radius}
            fill="none"
            stroke={dark ? "rgba(255,255,255,0.16)" : "rgba(15,23,42,0.12)"}
            strokeWidth={stroke}
          />
          {/* Primary WFC red rotating arc */}
          <circle
            cx={box / 2}
            cy={box / 2}
            r={radius}
            fill="none"
            stroke="#dc2626"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${circumference * 0.42} ${circumference * 0.58}`}
          />
          {/* Secondary crisp black/white accent arc */}
          <circle
            cx={box / 2}
            cy={box / 2}
            r={radius}
            fill="none"
            stroke={dark ? "#ffffff" : "#111827"}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${circumference * 0.16} ${circumference * 0.84}`}
            strokeDashoffset={-circumference * 0.52}
            opacity="0.85"
          />
        </svg>

        {/* Stationary centered WFC Enterprises logo */}
        <img
          src="/logo.jpeg"
          alt="WFC Enterprises"
          style={{ width: logo, height: logo }}
          className="rounded-full object-cover bg-white ring-1 ring-black/10 shadow-sm pointer-events-none"
        />
      </div>

      {label ? (
        <span
          className={`text-xs font-semibold tracking-wide ${
            dark ? "text-slate-200" : "text-slate-600"
          }`}
        >
          {label}
        </span>
      ) : null}
    </div>
  );
};

/**
 * Inline section / page loader that automatically suppresses the duplicate
 * floating global loader while mounted.
 */
export const WfcSectionLoader = ({
  size = "md",
  label = "Loading…",
  className = "py-14",
}) => {
  useEffect(() => {
    loadingTracker.startInline();
    return () => loadingTracker.endInline();
  }, []);

  return (
    <div className={`w-full flex flex-col items-center justify-center ${className}`}>
      <WfcLoader size={size} label={label} />
    </div>
  );
};

/**
 * Full-area fallback loader for route Suspense / initial page transitions.
 */
export const WfcPageLoader = ({ label = "Loading…" }) => {
  useEffect(() => {
    loadingTracker.startInline();
    return () => loadingTracker.endInline();
  }, []);

  return (
    <div className="min-h-screen bg-slate-300 flex items-center justify-center p-6">
      <div className="bg-white/95 backdrop-blur-md border border-slate-200/80 shadow-xl rounded-3xl px-8 py-7 flex flex-col items-center justify-center">
        <WfcLoader size="lg" label={label} />
      </div>
    </div>
  );
};

export default WfcLoader;
