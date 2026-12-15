import { useEffectEvent, useLayoutEffect, useState } from "react";
import { CHAT_LIFETIME } from "./chatHistory";

export function useChatExpiry(open, initialDeadline, onExpire) {
  const [expiresAt, setDeadline] = useState(initialDeadline);
  const expire = useEffectEvent(onExpire);

  useLayoutEffect(() => {
    if (!expiresAt) return;
    let timer;
    function check() {
      clearTimeout(timer);
      const left = expiresAt - Date.now();
      if (left > 0) timer = setTimeout(check, left);
      else {
        setDeadline(0);
        expire();
      }
    }
    // Background timers can be suspended across sleep or back/forward navigation.
    check();
    window.addEventListener("pageshow", check);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [expiresAt, open]);

  function touch() {
    const deadline = Date.now() + CHAT_LIFETIME;
    setDeadline(deadline);
    return deadline;
  }
  return { touch, setDeadline, expired: () => expiresAt > 0 && Date.now() >= expiresAt };
}
