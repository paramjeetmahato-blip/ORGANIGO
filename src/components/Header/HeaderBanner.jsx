import {useBrand} from "../../branding/brand";

function HeaderBanner({ visible, onClose }) {
  const brand = useBrand();
  if (!visible) return null;

  return (
    <div className="organigo-app-banner">
      <div className="app-banner-icon">🥬</div>

      <div className="app-banner-text">
        <strong>{brand.name} APP</strong>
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