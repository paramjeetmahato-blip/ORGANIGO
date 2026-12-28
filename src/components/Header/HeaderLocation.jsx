
// LOCATION ICON
function LocationIcon({ className = "" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}

// HEADER LOCATION
function HeaderLocation({
  storefront,
  expanded,
  selectedLocation,
  deliveryText,
  displayDistance,
  onOpen,
}) {
  if (storefront) {
    const full = selectedLocation?.fullAddress?.trim();
    const address = full && full !== "Address could not be identified" ? full : selectedLocation?.name;
    const status = selectedLocation?.available === true ? "Delivery available"
      : selectedLocation?.available === false ? "Delivery unavailable"
      : selectedLocation?.approximate
          ? "Choose exact delivery pin"
          : address ? "Check delivery" : "Select delivery location";
    return (
      <button type="button" className="organigo-location-bar shop-location"
        onClick={onOpen} aria-expanded={expanded}
        title={[address,displayDistance].filter(Boolean).join(" · ")}>
        <span className="shop-pin"><LocationIcon /></span>
        <span className="shop-address">
          <strong data-available={selectedLocation?.available}>
            {status}
            {selectedLocation?.distance != null && (
              <span className="delivery-distance">{displayDistance.replace(/ away$/, "")}</span>
            )}
          </strong>
          <span className="shop-location-label">{address || "Use GPS or enter your address"}</span>
        </span>
        <span className="orange-arrow" aria-hidden="true" />
      </button>
    );
  }

  return (
    <button
      type="button"
      className="organigo-location-bar"
      aria-expanded={expanded}
      onClick={onOpen}
    >
      <div className="organigo-location-details">

        <LocationIcon className="organigo-pin-icon" />

        <div className="organigo-location-address">
          <span>
            {selectedLocation
              ? "DELIVERING TO"
              : "DELIVERY LOCATION"}
          </span>

          <strong>
            {selectedLocation?.name
              ? selectedLocation.name
                  .split(",")
                  .slice(0, 2)
                  .join(", ")
              : "Choose your delivery address"}
          </strong>
        </div>

        <span className="orange-arrow" aria-hidden="true" />
      </div>

      <div className="organigo-delivery-status">

        <span
          className={
            selectedLocation?.available === true
              ? "status-available"
              : selectedLocation?.available === false
                ? "status-unavailable"
                : "status-pending"
          }
        >
          {deliveryText}
        </span>

        {selectedLocation?.distance != null && (
          <small>{displayDistance}</small>
        )}

      </div>
    </button>
  );
}

export default HeaderLocation;