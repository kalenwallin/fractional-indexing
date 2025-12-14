"use client";

import { useEffect, useRef, useState } from "react";

interface BuildInfo {
  buildId: string;
  timestamp: string;
}

export function useAutoRefresh(checkInterval = 60000) {
  const currentBuildIdRef = useRef<string | null>(null);
  const isInitializedRef = useRef(false);
  const [newVersionAvailable, setNewVersionAvailable] = useState(false);

  useEffect(() => {
    const checkForUpdates = async () => {
      try {
        const response = await fetch("/api/version", {
          cache: "no-store",
        });
        
        if (!response.ok) return;
        
        const data: BuildInfo = await response.json();
        
        // Store the initial build ID on first load
        if (!isInitializedRef.current) {
          currentBuildIdRef.current = data.buildId;
          isInitializedRef.current = true;
          return;
        }
        
        // Check if build ID has changed
        if (currentBuildIdRef.current && data.buildId !== currentBuildIdRef.current) {
          console.log("New version detected");
          setNewVersionAvailable(true);
        }
      } catch (error) {
        console.error("Failed to check for updates:", error);
      }
    };

    // Check immediately on mount
    checkForUpdates();

    // Set up periodic checks
    const interval = setInterval(checkForUpdates, checkInterval);

    // Also check when page becomes visible (user returns to tab)
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        checkForUpdates();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [checkInterval]);

  return newVersionAvailable;
}
