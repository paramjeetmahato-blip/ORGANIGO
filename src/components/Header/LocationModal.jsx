import { useLayoutEffect, useRef } from "react";
import "../../styles/header/DeliverySheet.css";
import DeliveryPin from "./DeliveryPin";
import MapAccess from "../../components/MapAccess";
import PlaceSearch from "./PlaceSearch";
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
  const panel = useRef(null);
  const drag = useRef(null);
  useLayoutEffect(() => {
    if (!locationOpen) return;
    const node = panel.current;
    const previous = document.activeElement;
    const trigger = document.querySelector(".organigo-location-bar[aria-expanded=true]");
    function position() {
      const anchor = trigger?.getBoundingClientRect();
      if (anchor) {
        node.style.setProperty("--anchor-x", anchor.left + "px");
        node.style.setProperty("--anchor-y", Math.max(12, anchor.bottom + 10) + "px");
      }
      const view = window.visualViewport;
      node.parentElement.style.height = (view?.height || window.innerHeight) + "px";
      node.parentElement.style.setProperty("top", (view?.offsetTop || 0) + "px", "important");
    }
    position();
    node.focus({preventScroll:true});
    window.addEventListener("resize",position);
    window.visualViewport?.addEventListener("resize",position);
    window.visualViewport?.addEventListener("scroll",position);
    return () => {
      window.removeEventListener("resize",position);
      window.visualViewport?.removeEventListener("resize",position);
      window.visualViewport?.removeEventListener("scroll",position);
      previous?.focus?.({preventScroll:true});
    };
  }, [locationOpen]);

  function keepFocus(event) {
    if (event.key !== "Tab") return;
    const controls = [...panel.current.querySelectorAll("button:not(:disabled),input:not(:disabled),a[href],[tabindex='0']")]
      .filter(el => el.getClientRects().length);
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && (event.target === first || event.target === panel.current)) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && event.target === last) {
      event.preventDefault();
      first?.focus();
    }
  }
  if (!locationOpen) return null;

  return (
    <div
      className="location-modal-backdrop delivery-overlay"
      onClick={onClose}
    >
      <div
        className="location-modal delivery-sheet"
        ref={panel} tabIndex={-1} onKeyDown={keepFocus}
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="delivery-heading">
          <div className="sheet-grip" aria-hidden="true"
            onPointerDown={event => {
              drag.current = event.clientY;
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={event => {
              if (drag.current !== null) panel.current.style.translate = "0 " + Math.max(0,event.clientY-drag.current) + "px";
            }}
            onPointerCancel={() => { drag.current = null; panel.current.style.translate = ""; }}
            onPointerUp={event => {
              const dismiss = drag.current !== null && event.clientY - drag.current > 68;
              drag.current = null;
              panel.current.style.translate = "";
              if (dismiss) onClose();
            }}
          />
          <span className="delivery-emblem"><LocationIcon /></span>
          <h2 id="location-modal-title">Select delivery location</h2>
          <button type="button" className="sheet-close" aria-label="Close location dialog" onClick={onClose}>
            <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
              <path d="M4 4l12 12M16 4 4 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/>
            </svg>
          </button>
        </div>

        {/* ADDRESS SEARCH */}

        <div className="sheet-content">
        <PlaceSearch onSelect={onSelectAddress}>
        <div className="location-search-box">
          <LocationIcon />

          <input
            type="text"
            aria-label="Search area, landmark or PIN code" id="organigo-location-search"
            name="deliveryLocation"
            placeholder="Search area, landmark or PIN code"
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
        <div className="delivery-actions">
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
            ? "Locating..."
            : "Use current location"}
        </button>

        {!locationLoading && <DeliveryPin canSave={Boolean(user)} onClose={onClose} selected={selectedLocation} onSelect={onSelectAddress}/>}

        </div>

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
          <div className="current-selected-location" data-available={selectedLocation.available}>
            <strong>Selected location</strong>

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
              Saved addresses
            </strong>

            {user && (
              <Link
                to="/addresses" state={{newDeliveryAddress:true}}
                onClick={onClose}
              >
                + Add new address
              </Link>
            )}
          </div>

          {!user ? (
            <div className="location-login-prompt">
              

              <Link to="/login" onClick={onClose}>
                Log in to see saved addresses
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
                  <span className="saved-address-icon" aria-hidden="true">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
                      <path d={address.label==="Work" ? "M3 7h18v13H3z M8 7V4h8v3 M3 12h18 M12 10v4" :
                        address.label==="Home" ? "M2 11 12 3l10 8M5 9v12h14V9M10 21v-7h4v7" :
                        "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z"}/>
                    </svg>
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
          <span className="request-address-icon" aria-hidden="true">↗</span>

          <span>Request address from someone else</span>

          <span className="request-address-arrow">›</span>
        </button>


        <button
          type="button"
          className="location-browse-only"
          onClick={onClose}
        >
          Continue browsing
        </button>

        </div>
      </div>
    </div>
  );
}

export default LocationModal;