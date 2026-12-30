import { useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";

import { getToken, clearSession } from "../../../../utils/auth";
import useAdminIdleSession from "../hooks/useAdminIdleSession";
import { revokeCurrentAdminSession } from "../services/adminSessionClient";
import AdminSessionWarning from "./AdminSessionWarning";

export default function AdminSessionGuard({
  token,
  children,
  role = "superadmin",
  loginPath = "/super-admin/login"
}) {
  const navigate = useNavigate();
  const loggingOut = useRef(false);

  const session = useAdminIdleSession(
    role,
    token
  );

  const logout = useCallback((message) => {
    if (
      loggingOut.current ||
      getToken() !== token
    ) return;

    loggingOut.current = true;

    // Immediately remove local access.
    clearSession();

    // Attempt server-side revocation without delaying logout.
    void revokeCurrentAdminSession(token)
      .catch(() => {
        console.warn(
          "Server-side session revocation could not be confirmed."
        );
      });

    navigate(loginPath, {
      replace: true,
      state: { message }
    });
  }, [token, navigate, loginPath]);

  useEffect(() => {
    if (session.status === "expired") {
      logout(
        "Your secure session has expired. Please sign in again."
      );
    }
  }, [session.status, logout]);

  if (
    session.status === "inactive" ||
    session.status === "expired"
  ) {
    return (
      <p role="status">
        Checking secure session...
      </p>
    );
  }

  return (
    <>
      {children}

      {session.status === "warning" && (
        <AdminSessionWarning
          remainingMs={session.remainingMs}
          onContinue={session.continueSession}
          onLogout={() => logout(
            "You have been signed out."
          )}
        />
      )}
    </>
  );
}
