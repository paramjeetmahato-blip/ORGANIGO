import React from "react";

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
  selectedLocation,
  deliveryText,
  displayDistance,
  onOpen,
}) {
  return (
    <button
      type="button"
      className="organigo-location-bar"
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

        <span className="organigo-location-chevron">
          ⌄
        </span>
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