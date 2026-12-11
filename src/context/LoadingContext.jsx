import React, { createContext, useContext, useEffect, useState, useRef } from "react";
import { loadingTracker } from "../utils/loadingTracker";
import { WfcLoader } from "../components/WfcLoader";

const LoadingContext = createContext(null);

const SHOW_DELAY_MS = 140; // Avoid flickering on sub-140ms local/cached requests
const MIN_VISIBLE_MS = 220; // Keep fade-in/out smooth once displayed

export const LoadingProvider = ({ children }) => {
  const [state, setState] = useState(() => loadingTracker.getSnapshot());
  const [visible, setVisible] = useState(false);
  const shownAtRef = useRef(0);
  const showTimerRef = useRef(null);
  const hideTimerRef = useRef(null);

  useEffect(() => {
    return loadingTracker.subscribe(setState);
  }, []);

  const shouldShow =
    (state.activeRequests > 0 || state.routeLoading > 0) &&
    state.inlineLoaders === 0;

  useEffect(() => {
    if (shouldShow) {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      if (!visible && !showTimerRef.current) {
        showTimerRef.current = setTimeout(() => {
          showTimerRef.current = null;
          shownAtRef.current = Date.now();
          setVisible(true);
        }, SHOW_DELAY_MS);
      }
    } else {
      if (showTimerRef.current) {
        clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
      if (visible && !hideTimerRef.current) {
        const elapsed = Date.now() - shownAtRef.current;
        const remaining = Math.max(0, MIN_VISIBLE_MS - elapsed);
        hideTimerRef.current = setTimeout(() => {
          hideTimerRef.current = null;
          setVisible(false);
        }, remaining);
      }
    }
  }, [shouldShow, visible]);

  useEffect(() => {
    return () => {
      if (showTimerRef.current) clearTimeout(showTimerRef.current);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  return (
    <LoadingContext.Provider value={state}>
      {children}
      {/* Non-blocking global branded loader overlay with smooth fade transitions */}
      <div
        className={`fixed inset-0 z-[9990] pointer-events-none flex items-center justify-center transition-opacity duration-200 ${
          visible ? "opacity-100" : "opacity-0"
        }`}
        aria-hidden={!visible}
      >
        {visible && (
          <div className="bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-2xl rounded-2xl px-5 py-3.5 flex items-center justify-center">
            <WfcLoader size="sm" label="Loading…" />
          </div>
        )}
      </div>
    </LoadingContext.Provider>
  );
};

export const useLoading = () => useContext(LoadingContext);

export default LoadingContext;
