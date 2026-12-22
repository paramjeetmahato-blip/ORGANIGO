import { useState } from "react";
import SecurityDevices from "./SecurityDevices";
import SecurityHistory from "./SecurityHistory";
import Icon from "../../../components/Icon";
import "../styles/SecurityCentre.css";

const sections = [
  { id: "devices", label: "Devices" },
  { id: "login", label: "Login History" },
  { id: "audit", label: "Audit Logs" }
];

export default function SecurityCentre({ onLogout }) {
  const [section, setSection] = useState("devices");

  return (
    <section className="og-security-centre">

      <header className="og-centre-heading">
        <div className="og-centre-icon">
          <Icon name="security" />
        </div>

        <div>
          <h1>Security Centre</h1>
          <p>Manage account protection and security activity.</p>
        </div>
      </header>

      <nav
        className="og-centre-navigation"
        aria-label="Security sections"
      >
        {sections.map(item => (
          <button
            key={item.id}
            type="button"
            aria-pressed={section === item.id}
            className={section === item.id ? "active" : ""}
            onClick={() => setSection(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {section === "devices" ? (
        <SecurityDevices onLogout={onLogout} />
      ) : (
        <SecurityHistory
          key={section}
          mode={section}
          onLogout={onLogout}
        />
      )}

    </section>
  );
}
