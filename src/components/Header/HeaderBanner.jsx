import React from "react";

function HeaderBanner({ visible, onClose }) {
  if (!visible) return null;

  return (
    <div className="organigo-app-banner">
      <div className="app-banner-icon">🥬</div>

      <div className="app-banner-text">
        <strong>ORGANIGO APP</strong>
        <small>Get a fresher shopping experience!</small>
      </div>

      <button
        className="app-download-button"
        type="button"
        disabled
      >
        Coming Soon
      </button>

      <button
        type="button"
        className="app-banner-close"
        onClick={onClose}
        aria-label="Close app announcement"
      >
        ✕
      </button>
    </div>
  );
}

export default HeaderBanner;