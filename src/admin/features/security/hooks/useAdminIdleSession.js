import { useEffect, useState, useRef } from "react";
import { getToken } from "../../../../utils/auth";
import {
  verifyAdminSession,
  ACTIVITY_SYNC_INTERVAL_MS
} from "../services/adminSessionClient";
import {
  getIdleState,
  canTrackAdminActivity
} from "../utils/adminIdlePolicy.mjs";

const ACTIVITY_KEY = "organigoAdminLastActivity";

function readActivity() {
  const value = sessionStorage.getItem(ACTIVITY_KEY);
  return value === null ? NaN : Number(value);
}

export default function useAdminIdleSession(role, token) {
  const enabled = canTrackAdminActivity(role, token);

  const continueSessionRef = useRef(null);

  const [idleState, setIdleState] = useState({
    status: "inactive",
    remainingMs: 0
  });

  useEffect(() => {
    if (!enabled) return;

    let lastActivityAt = readActivity();
    let expired = false;

    let lastSyncAt = 0;
    let syncing = false;

    const controller = new AbortController();

    async function syncBackendSession(now) {
      if (
        expired ||
        syncing ||
        controller.signal.aborted ||
        getToken() !== token ||
        now - lastSyncAt < ACTIVITY_SYNC_INTERVAL_MS
      ) return;

      syncing = true;
      lastSyncAt = now;

      try {
        const result = await verifyAdminSession(
          token,
          controller.signal
        );

        if (
          controller.signal.aborted ||
          getToken() !== token
        ) return;

        if (result === "expired") {
          expired = true;
          lastActivityAt = NaN;

          setIdleState({
            status: "expired",
            remainingMs: 0
          });
        }
      } catch {
        // Network errors must not extend the local idle timer.
        // Retry only on a later genuine user activity.
      } finally {
        syncing = false;
      }
    }

    continueSessionRef.current = async () => {
      const now = Date.now();

      if (
        expired ||
        syncing ||
        controller.signal.aborted ||
        getToken() !== token ||
        getIdleState(lastActivityAt, now).status !== "warning"
      ) return false;

      syncing = true;
      lastSyncAt = now;

      try {
        const result = await verifyAdminSession(
          token,
          controller.signal
        );

        if (
          controller.signal.aborted ||
          getToken() !== token
        ) return false;

        const confirmedAt = Date.now();

        if (
          expired ||
          result !== "active" ||
          getIdleState(
            lastActivityAt,
            confirmedAt
          ).status === "expired"
        ) {
          expired = true;
          lastActivityAt = NaN;
          sessionStorage.removeItem(ACTIVITY_KEY);
          check();
          return false;
        }

        lastActivityAt = confirmedAt;
        lastSyncAt = confirmedAt;

        sessionStorage.setItem(
          ACTIVITY_KEY,
          String(confirmedAt)
        );

        check();
        return true;
      } catch {
        return false;
      } finally {
        syncing = false;
      }
    };

    function check() {
      if (getToken() !== token) return;

      const state = getIdleState(lastActivityAt);

      if (state.status === "expired") {
        expired = true;
      }

      setIdleState(state);
    }

    function recordActivity(event) {
      if (
        expired ||
        getToken() !== token ||
        !event.isTrusted ||
        document.visibilityState !== "visible"
      ) return;

      const now = Date.now();
      const state = getIdleState(lastActivityAt, now);

      if (state.status !== "active") {
        check();
        return;
      }

      // Limit storage writes during continuous activity.
      if (now - lastActivityAt < 1000) return;

      lastActivityAt = now;
      void syncBackendSession(now);

      sessionStorage.setItem(
        ACTIVITY_KEY,
        String(now)
      );

      check();
    }

    const events = [
      "pointerdown",
      "pointermove",
      "keydown",
      "touchstart",
      "wheel"
    ];

    events.forEach(event => {
      window.addEventListener(event, recordActivity, {
        passive: true
      });
    });

    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);

    const timer = window.setInterval(check, 1000);

    check();

    return () => {
      window.clearInterval(timer);
      controller.abort();
      continueSessionRef.current = null;

      events.forEach(event => {
        window.removeEventListener(event, recordActivity);
      });

      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
    };
  }, [enabled, token]);

  return {
    ...(enabled
      ? idleState
      : { status: "inactive", remainingMs: 0 }),
    continueSession: async () =>
      continueSessionRef.current
        ? continueSessionRef.current()
        : false
  };
}
