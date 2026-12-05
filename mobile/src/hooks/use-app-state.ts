import { useEffect, useState } from "react";
import { AppState, AppStateStatus } from "react-native";

/**
 * Tracks whether the app is currently in the foreground ("active").
 * Used to pause polling in the background and refresh on foreground return.
 */
export function useIsAppActive(onForeground?: () => void): boolean {
  const [isActive, setIsActive] = useState(AppState.currentState === "active");

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState: AppStateStatus) => {
      const nowActive = nextState === "active";
      setIsActive(nowActive);
      if (nowActive && onForeground) {
        onForeground();
      }
    });

    return () => {
      subscription.remove();
    };
  }, [onForeground]);

  return isActive;
}
