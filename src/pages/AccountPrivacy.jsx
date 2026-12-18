import { Link, useNavigate } from "react-router-dom";
import "../styles/customer/AccountPrivacy.css";

function AccountPrivacy() {
  const navigate = useNavigate();

  return (
    <div className="account-privacy-page">

      <header className="account-privacy-header">
        <button
          type="button"
          className="account-privacy-back"
          onClick={() => navigate(-1)}
          aria-label="Go back"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>

        <div>
          <h1>Account & Privacy</h1>
          <span>Manage your account preferences</span>
        </div>
      </header>

      <main className="account-privacy-container">

        <section className="account-delete-card">

          <div className="account-delete-top">
            <div className="account-delete-icon">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 7h16" />
                <path d="M10 11v6M14 11v6" />
                <path d="M5 7l1 14h12l1-14" />
                <path d="M9 7V4h6v3" />
              </svg>
            </div>

            <span className="account-delete-label">
              ACCOUNT MANAGEMENT
            </span>
          </div>

          <h2>Delete Your Account</h2>

          <p className="account-delete-description">
            We're sorry to see you go. If you decide to leave ORGANIGO,
            you can request the permanent deletion of your customer account.
          </p>

          <div className="account-delete-divider" />

          <div className="account-delete-warning">
            <div className="account-warning-icon">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 3L2.8 20h18.4L12 3z" />
                <path d="M12 9v5" />
                <path d="M12 17.5h.01" />
              </svg>
            </div>

            <div>
              <h3>Before you continue</h3>
              <p>
                Account deletion may permanently remove your account
                information and access. Any applicable pending orders
                or obligations may need to be resolved first.
              </p>
            </div>
          </div>

          <div className="account-delete-actions">
            <Link
              to="/account/support"
              className="account-delete-button"
            >
              Request Account Deletion

              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </Link>

            <span className="account-delete-helper">
              Your request will be directed to ORGANIGO support.
            </span>
          </div>

        </section>

        <footer className="account-privacy-footer">
          <span className="account-footer-brand">ORGANIGO</span>
          <span className="account-footer-dot">•</span>
          Freshness • Trust • Convenience
        </footer>

      </main>
    </div>
  );
}

export default AccountPrivacy;
