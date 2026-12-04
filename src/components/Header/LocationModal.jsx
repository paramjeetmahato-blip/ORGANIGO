import React from "react";
import { Link } from "react-router-dom";
import MapPicker from "./MapPicker";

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

function LocationModal({
  locationOpen,
  onClose,
  locationQuery,
  setLocationQuery,
  locationLoading,
  locationMessage,
  locationResults,
  onSelectAddress,
  onUseCurrentLocation,
  selectedLocation,
  user,
  addressesLoading,
  savedAddresses,
  selectedAddressId,
  onSelectSavedAddress,
  selectingAddressId,
  onRequestAddress,
    mapLocation,
  onMapLocationChange,
  onConfirmMapLocation,
}) {
  if (!locationOpen) return null;

  return (
    <div
      className="location-modal-backdrop"
      onClick={onClose}
    >
      <div
        className="location-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="location-modal-close"
          aria-label="Close location dialog"
          onClick={onClose}
        >
          ×
        </button>

        {/* HEADING */}

        <div className="location-modal-heading">
          <div>
            <h2 id="location-modal-title">
              Select your Location
            </h2>
            <p>
              Choose where you want your order delivered.
            </p>
          </div>

          <img
            className="location-modal-logo"
            src="/organigo_logo.svg"
            alt="ORGANIGO"
          />
        </div>

        {/* ADDRESS SEARCH */}

        <div className="location-search-box">
          <LocationIcon />

          <input
            type="text"
            id="organigo-location-search"
            name="deliveryLocation"
            placeholder="Search delivery location"
            value={locationQuery}
            autoComplete="off"
            onChange={(event) => {
              setLocationQuery(event.target.value);
            }}
          />

          {locationQuery && (
            <button
              type="button"
              className="location-search-clear"
              aria-label="Clear location search"
              onClick={() => setLocationQuery("")}
            >
              ×
            </button>
          )}
        </div>

        {locationLoading && (
          <p className="location-loading">
            Finding your location...
          </p>
        )}

        {locationMessage && (
          <p className="location-error">
            {locationMessage}
          </p>
        )}

        {/* SEARCH RESULTS */}

        {locationResults.length > 0 && (
          <div className="location-results">
            {locationResults.map((place) => (
              <button
                type="button"
                key={place.place_id}
                className="location-result-item"
                onClick={() => onSelectAddress(place)}
              >
                <LocationIcon className="modern-location-icon" />

                <div>
                  <strong>
                    {place.name ||
                      place.display_name.split(",")[0]}
                  </strong>

                  <small>{place.display_name}</small>
                </div>
              </button>
            ))}
          </div>
        )}

        {locationQuery.trim().length >= 3 &&
          !locationLoading &&
          locationResults.length === 0 &&
          !locationMessage && (
            <p className="location-no-results">
              No matching address found. Try another area or PIN code.
            </p>
          )}

        {/* GPS LOCATION */}

        <button
          type="button"
          className="use-current-location-btn"
          onClick={onUseCurrentLocation}
          disabled={locationLoading}
        >
          <LocationIcon />

          {locationLoading
            ? "Detecting current location..."
            : "Use current location"}
        </button>

{/* ORGANIGO MAP PICKER */}

<MapPicker
  latitude={mapLocation?.latitude ?? selectedLocation?.latitude}
  longitude={mapLocation?.longitude ?? selectedLocation?.longitude}
  onLocationChange={onMapLocationChange}
/>

<button
  type="button"
  className="organigo-map-confirm-btn"
  onClick={onConfirmMapLocation}
  disabled={!mapLocation}
>
  Confirm Map Location
  <span>→</span>
</button>

        {/* SELECTED LOCATION */}

        {selectedLocation && (
          <div className="current-selected-location">
            <strong>Currently selected location</strong>

            <p>{selectedLocation.name}</p>

            <small>
              {selectedLocation.available === true
                ? `✓ Delivery available · ${selectedLocation.distance} km from hub`
                : selectedLocation.available === false
                  ? `✕ Outside delivery area · ${selectedLocation.distance} km from hub`
                  : "Location coordinates need verification."}
            </small>
          </div>
        )}

        {/* SAVED ADDRESSES */}

        <section className="saved-addresses-section">
          <div className="saved-addresses-heading">
            <strong className="address-section-heading">
              Your saved addresses
            </strong>

            {user && (
              <Link
                to="/addresses"
                onClick={onClose}
              >
                + Add new address
              </Link>
            )}
          </div>

          {!user ? (
            <div className="location-login-prompt">
              <p>
                Login to view and select your saved addresses.
              </p>

              <Link to="/login" onClick={onClose}>
                Login to your account
              </Link>
            </div>
          ) : addressesLoading ? (
            <p className="location-loading">
              Loading your saved addresses...
            </p>
          ) : savedAddresses.length > 0 ? (
            <div className="saved-addresses-list">
              {savedAddresses.map((address) => (
                <button
                  type="button"
                  key={address._id}
                  className={`saved-address-item ${
                    selectedAddressId === address._id
                      ? "selected"
                      : ""
                  }`}
                  onClick={() => onSelectSavedAddress(address)}
                  disabled={selectingAddressId !== null}
                >
                  <span className="saved-address-icon">
                    {address.label === "Work" ? "▣" : "⌂"}
                  </span>

                  <div className="saved-address-details">
                    <strong>
                      {address.label || "Home"}

                      {selectedAddressId === address._id
                        ? " ✓"
                        : ""}
                    </strong>

                    <small>
                      {[
                        address.houseNo,
                        address.area,
                        address.landmark,
                        address.city,
                        address.state,
                        address.pincode,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </small>
                  </div>

                  {selectingAddressId === address._id && (
                    <span className="address-saving">
                      Saving...
                    </span>
                  )}
                </button>
              ))}
            </div>
          ) : (
            <p className="location-no-results">
              You have not saved any address yet. Add an address to use it later.
            </p>
          )}
        </section>

        {/* REQUEST ADDRESS */}

        <button
          type="button"
          className="request-address-btn"
          onClick={onRequestAddress}
        >
          <span className="request-address-icon">↗</span>

          <span>Request address from someone else</span>

          <span className="request-address-arrow">›</span>
        </button>

        <p className="location-modal-footer">
          Delivery availability is checked using your selected
          location and ORGANIGO delivery radius.
        </p>
      </div>
    </div>
  );
}

export default LocationModal;