import { useState } from "react";
import StoreOverview from "./StoreOverview";
import StoreAdminManagement from "./StoreAdminManagement";
import "../styles/StoreManagementCentre.css";

export default function StoreManagementCentre({
  onLogout
}) {
  const [section, setSection] = useState(()=>new URLSearchParams(window.location.search).get("service")==="staff"?"management":"overview");

  return (
    <div className="og-store-centre">

      <nav
        className="og-store-centre-nav"
        aria-label="Store management sections"
      >
        <button
          type="button"
          aria-pressed={section === "overview"}
          onClick={() => setSection("overview")}
        >
          Store directory
        </button>

        <button
          type="button"
          aria-pressed={section === "management"}
          onClick={() => setSection("management")}
        >
          Store &amp; employee management
        </button>
      </nav>

      {section === "overview" ? (
        <StoreOverview onLogout={onLogout} />
      ) : (
        <StoreAdminManagement />
      )}

    </div>
  );
}
