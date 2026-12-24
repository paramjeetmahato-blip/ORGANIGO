import DeliveryPin from "./DeliveryPin";
import MapAccess from "../../components/MapAccess";
import PlaceSearch from "./PlaceSearch";
import {useBrand} from "../../branding/brand";
import { Link } from "react-router-dom";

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
  searchingArea,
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
}) {
  const brand = useBrand();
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

        <div className="location-modal-heading">
          <div>
            <h2 id="location-modal-title">
              Where should we deliver?
            </h2>

            <p>
              Enable your device location or enter your delivery area manually to find nearby stores and products.
            </p>
          </div>

          <img
            className="location-modal-logo"
            src={brand.logo}
            alt={brand.name}
          />
        </div>

        {/* GPS LOCATION */}

        <button
          type="button"
          className="use-current-location-btn"
          onClick={() => onUseCurrentLocation(false)}
          disabled={locationLoading || searchingArea}
          aria-busy={locationLoading}
          aria-live="polite"
        >
          <LocationIcon />

          {locationLoading
            ? "Detecting current location..."
            : "Use current location"}
        </button>

        {!locationLoading && <DeliveryPin selected={selectedLocation} onSelect={onSelectAddress}/>}

        {/* ADDRESS SEARCH */}

        <PlaceSearch onSelect={onSelectAddress}>
        <div className="location-search-box">
          <LocationIcon />

          <input
            type="text"
            aria-label="Search area, city or PIN code" id="organigo-location-search"
            name="deliveryLocation"
            placeholder="Search area, city or PIN code"
            disabled={locationLoading}
            value={locationQuery}
            autoComplete="off"
            onChange={(event) =>
              setLocationQuery(event.target.value)
            }
          />

          {locationQuery && (
            <button
              type="button"
              className="location-search-clear"
              aria-label="Clear search"
              onClick={() => setLocationQuery("")}
            >
              ×
            </button>
          )}
        </div>

        </PlaceSearch>
        {searchingArea && <p className="location-loading" role="status">Searching addresses…</p>}
        {!locationLoading && !searchingArea && locationMessage && (
          <div className="location-error" role="alert">
            <div className="location-error-content">
              <p>{locationMessage}</p>
            </div>
          </div>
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

        {/* SELECTED LOCATION */}

        {selectedLocation && (
          <div className="current-selected-location">
            <strong>Currently selected location</strong>

            <p>{selectedLocation.name}</p>
            <MapAccess point={selectedLocation}/>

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
                to="/addresses" state={{newDeliveryAddress:true}}
                onClick={onClose}
              >
                + Enter address manually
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


        <button
          type="button"
          className="location-browse-only"
          onClick={onClose}
          style={{
            width: "100%",
            padding: "12px",
            border: "1px solid #dce7df",
            borderRadius: "10px",
            background: "#fff",
            color: "#526458",
            cursor: "pointer"
          }}
        >
          Continue browsing
        </button>

        <p className="location-modal-footer">

          Delivery availability is checked using your selected
          location and {brand.name} delivery radius.
        </p>
      </div>
    </div>
  );
}

export default LocationModal;