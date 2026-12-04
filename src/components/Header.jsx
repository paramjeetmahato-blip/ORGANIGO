
import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  getUser,
  getToken,
  clearSession,
} from "../utils/auth";

import { useCart } from "../context/CartContext";
import API_BASE_URL from "../services/api";

import HeaderBanner from "./header/HeaderBanner";
import HeaderLogo from "./header/HeaderLogo";
import HeaderLocation from "./header/HeaderLocation";
import HeaderSearch from "./header/HeaderSearch";
import HeaderCart from "./header/HeaderCart";
import HeaderAccount from "./header/HeaderAccount";
import LocationModal from "./header/LocationModal";

import getAccurateLocation from "./header/getAccurateLocation";

import "../styles/Header.css";

const API_URL = `${API_BASE_URL}/api/addresses`;

const defaultHub = {
  latitude: 22.5504,
  longitude: 85.8025,
  radius: 10,
  active: true,
};

// =====================================
// DISTANCE CALCULATION
// =====================================

function getDistanceKm(lat1, lon1, lat2, lon2) {
  const toRad = (value) => (value * Math.PI) / 180;

  const earthRadius = 6371;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) ** 2;

  return (
    earthRadius *
    2 *
    Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  );
}

// =====================================
// DELIVERY SETTINGS
// =====================================

function getHubSettings() {
  try {
    const saved = JSON.parse(
      localStorage.getItem("organigoDeliverySettings") || "null"
    );

    return saved
      ? { ...defaultHub, ...saved }
      : defaultHub;
  } catch {
    return defaultHub;
  }
}

// =====================================
// SAVED LOCATION
// =====================================

function getSavedLocation() {
  try {
    return JSON.parse(
      localStorage.getItem("organigoSelectedLocation") || "null"
    );
  } catch {
    return null;
  }
}

// =====================================
// VALID LOCATION CHECK
// =====================================

function hasValidCoordinates(location) {
  return (
    location?.latitude != null &&
    location?.longitude != null &&
    Number.isFinite(Number(location.latitude)) &&
    Number.isFinite(Number(location.longitude)) &&
    Math.abs(Number(location.latitude)) <= 90 &&
    Math.abs(Number(location.longitude)) <= 180
  );
}

// =====================================
// HEADER COMPONENT
// =====================================

function Header() {
  const navigate = useNavigate();

  const accountRef = useRef(null);
  const recognitionRef = useRef(null);

  const autoLocationStarted = useRef(false);

  const { cartItems, cartTotal } = useCart();

  // =====================================
  // USER
  // =====================================

  const [user, setUser] = useState(getUser);

  // =====================================
  // SEARCH
  // =====================================

  const [searchQuery, setSearchQuery] = useState("");
  const [isListening, setIsListening] = useState(false);

  // =====================================
  // APP BANNER
  // =====================================

  const [appBannerVisible, setAppBannerVisible] = useState(
    () => localStorage.getItem("organigoAppBannerHidden") !== "true"
  );

  const closeAppBanner = () => {
    localStorage.setItem("organigoAppBannerHidden", "true");
    setAppBannerVisible(false);
  };

  // =====================================
  // ACCOUNT AND LOCATION MODAL
  // =====================================

  const [accountOpen, setAccountOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);

  // =====================================
  // LOCATION MODAL OPEN/CLOSE CONTROL
  // =====================================

  useEffect(() => {
    if (locationOpen) {
      document.body.classList.add("organigo-location-modal-open");
      document.body.style.overflow = "hidden";
    } else {
      document.body.classList.remove("organigo-location-modal-open");
      document.body.style.overflow = "";
    }

    return () => {
      document.body.classList.remove("organigo-location-modal-open");
      document.body.style.overflow = "";
    };
  }, [locationOpen]);

  // =====================================
  // LOCATION STATES
  // =====================================

  const [locationQuery, setLocationQuery] = useState("");
  const [locationResults, setLocationResults] = useState([]);

  const [selectedLocation, setSelectedLocation] =
    useState(getSavedLocation);

  // =====================================
  // ORGANIGO MAP LOCATION
  // =====================================

  const [mapLocation, setMapLocation] = useState(() => {
    const saved = getSavedLocation();

    if (hasValidCoordinates(saved)) {
      return {
        latitude: Number(saved.latitude),
        longitude: Number(saved.longitude),
      };
    }

    return {
      latitude: defaultHub.latitude,
      longitude: defaultHub.longitude,
    };
  });

  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState(null);

  const [addressesLoading, setAddressesLoading] = useState(false);
  const [selectingAddressId, setSelectingAddressId] = useState(null);

  const [locationLoading, setLocationLoading] = useState(false);
  const [locationMessage, setLocationMessage] = useState("");

  const [locationPermission, setLocationPermission] =
    useState("prompt");

  const [initialAddressCheckComplete, setInitialAddressCheckComplete] =
    useState(() => !getToken());

  // =====================================
  // CART COUNT
  // =====================================

  const cartCount = cartItems.reduce(
    (total, item) => total + Number(item.quantity || 0),
    0
  );

  // =====================================
  // CHECK DELIVERY DISTANCE
  // =====================================

  const checkDelivery = (latitude, longitude) => {
    const hub = getHubSettings();

    const distance = getDistanceKm(
      Number(hub.latitude),
      Number(hub.longitude),
      Number(latitude),
      Number(longitude)
    );

    return {
      distance: Number(distance.toFixed(2)),
      available:
        hub.active !== false &&
        distance <= Number(hub.radius || 10),
    };
  };

  // =====================================
  // REFRESH USER
  // =====================================

  useEffect(() => {
    const refreshUser = () => {
      setUser(getUser());
    };

    window.addEventListener("organigoAuthChanged", refreshUser);
    window.addEventListener("storage", refreshUser);

    return () => {
      window.removeEventListener("organigoAuthChanged", refreshUser);
      window.removeEventListener("storage", refreshUser);
    };
  }, []);

  // =====================================
  // LOCATION PERMISSION
  // =====================================

  useEffect(() => {
    let permissionStatus = null;

    const checkPermission = async () => {
      try {
        if (!navigator.permissions) {
          setLocationPermission("prompt");
          return;
        }

        permissionStatus = await navigator.permissions.query({
          name: "geolocation",
        });

        setLocationPermission(permissionStatus.state);

        permissionStatus.onchange = () => {
          setLocationPermission(permissionStatus.state);
        };
      } catch (error) {
        console.log("Location permission:", error);
        setLocationPermission("prompt");
      }
    };

    checkPermission();

    return () => {
      if (permissionStatus) {
        permissionStatus.onchange = null;
      }
    };
  }, []);

  // =====================================
  // LOAD SAVED ADDRESSES
  // =====================================

  const loadSavedAddresses = async () => {
    const token = getToken();

    if (!token) {
      setSavedAddresses([]);
      setSelectedAddressId(null);
      setInitialAddressCheckComplete(true);
      return;
    }

    try {
      setAddressesLoading(true);

      const response = await fetch(API_URL, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load addresses.");
      }

      setSavedAddresses(data.addresses || []);
      setSelectedAddressId(data.selectedAddressId || null);

      if (data.selectedAddress) {
        const address = data.selectedAddress;

        const hasCoordinates =
          address.latitude !== null &&
          address.latitude !== undefined &&
          address.longitude !== null &&
          address.longitude !== undefined;

        const finalLocation = {
          name: [
            address.area,
            address.city,
            address.state,
          ]
            .filter(Boolean)
            .join(", "),

          fullAddress: [
            address.houseNo,
            address.area,
            address.landmark,
            address.city,
            address.state,
            address.pincode,
          ]
            .filter(Boolean)
            .join(", "),

          latitude: hasCoordinates ? Number(address.latitude) : null,
          longitude: hasCoordinates ? Number(address.longitude) : null,

          source: "saved-address",
          addressId: address._id,
        };

        if (hasCoordinates) {
          const result = checkDelivery(
            address.latitude,
            address.longitude
          );

          finalLocation.distance = result.distance;
          finalLocation.available = result.available;
        } else {
          finalLocation.available = null;
          finalLocation.distance = null;
        }

        if (hasCoordinates) {
          localStorage.setItem(
            "organigoSelectedLocation",
            JSON.stringify(finalLocation)
          );
        } else {
          localStorage.removeItem("organigoSelectedLocation");
        }

        setSelectedLocation(finalLocation);

        if (hasCoordinates) {
          setMapLocation({
            latitude: Number(address.latitude),
            longitude: Number(address.longitude),
          });
        }

        window.dispatchEvent(
          new Event("organigoSelectedAddressUpdated")
        );
      } else {
        setSelectedLocation(null);
        localStorage.removeItem("organigoSelectedLocation");
      }
    } catch (error) {
      console.error("Load Saved Addresses Error:", error);

      setLocationMessage(
        "Saved addresses load nahi ho paaye. Please try again."
      );
    } finally {
      setAddressesLoading(false);
      setInitialAddressCheckComplete(true);
    }
  };

  // =====================================
  // LOAD ADDRESS AFTER LOGIN
  // =====================================

  useEffect(() => {
    if (user && getToken()) {
      setInitialAddressCheckComplete(false);
      loadSavedAddresses();
    } else {
      setSavedAddresses([]);
      setSelectedAddressId(null);
      setInitialAddressCheckComplete(true);
    }
  }, [user]);
  // =====================================
// REFRESH ADDRESS AFTER ADDRESS CHANGES
// =====================================

useEffect(() => {
  const handleAddressChange = () => {
    if (user && getToken()) {
      loadSavedAddresses();
    }
  };

  window.addEventListener(
    "organigoSavedAddressChanged",
    handleAddressChange
  );

  return () => {
    window.removeEventListener(
      "organigoSavedAddressChanged",
      handleAddressChange
    );
  };
}, [user]);

  // =====================================
  // CLOSE DROPDOWNS
  // =====================================

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        accountRef.current &&
        !accountRef.current.contains(event.target)
      ) {
        setAccountOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setAccountOpen(false);
        setLocationOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("touchstart", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("touchstart", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  // =====================================
  // LOGOUT
  // =====================================

  const handleLogout = () => {
    clearSession();

    localStorage.removeItem("organigoSelectedLocation");

    setUser(null);
    setSelectedLocation(null);
    setSavedAddresses([]);
    setSelectedAddressId(null);
    setAccountOpen(false);

    navigate("/");
  };

  // =====================================
  // PRODUCT SEARCH
  // =====================================

  const handleSearch = (event) => {
    const value = event.target.value;

    setSearchQuery(value);

    window.dispatchEvent(
      new CustomEvent("organigoSearch", {
        detail: value,
      })
    );
  };

  const clearSearch = () => {
    setSearchQuery("");

    window.dispatchEvent(
      new CustomEvent("organigoSearch", {
        detail: "",
      })
    );
  };

  // =====================================
  // ORGANIGO VOICE SEARCH
  // =====================================

  const startVoiceSearch = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert(
        "Voice search is not supported in this browser. Please use Chrome."
      );
      return;
    }

    const recognition = new SpeechRecognition();

    recognition.lang = "hi-IN";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognitionRef.current = recognition;

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event) => {
      const spokenText = event.results[0][0].transcript.trim();

      setSearchQuery(spokenText);

      window.dispatchEvent(
        new CustomEvent("organigoSearch", {
          detail: spokenText,
        })
      );
    };

    recognition.onerror = (event) => {
      console.error("Voice Search Error:", event.error);

      if (event.error === "not-allowed") {
        alert(
          "Please allow microphone permission to use voice search."
        );
      } else if (event.error !== "no-speech") {
        alert("Voice search failed. Please try again.");
      }
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    try {
      recognition.start();
    } catch (error) {
      console.error("Voice Search Start Error:", error);
      setIsListening(false);
    }
  };

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Recognition may already have stopped.
        }
      }
    };
  }, []);

  // =====================================
  // REFRESH DELIVERY SETTINGS
  // =====================================

  useEffect(() => {
    const refreshSettings = () => {
      const newSettings = getHubSettings();
      const saved = getSavedLocation();

      if (hasValidCoordinates(saved)) {
        const distance = getDistanceKm(
          Number(newSettings.latitude),
          Number(newSettings.longitude),
          Number(saved.latitude),
          Number(saved.longitude)
        );

        const updated = {
          ...saved,
          distance: Number(distance.toFixed(2)),
          available:
            newSettings.active !== false &&
            distance <= Number(newSettings.radius || 10),
        };

        localStorage.setItem(
          "organigoSelectedLocation",
          JSON.stringify(updated)
        );

        setSelectedLocation(updated);
      }
    };

    window.addEventListener(
      "organigoDeliverySettingsUpdated",
      refreshSettings
    );

    window.addEventListener("storage", refreshSettings);

    return () => {
      window.removeEventListener(
        "organigoDeliverySettingsUpdated",
        refreshSettings
      );

      window.removeEventListener("storage", refreshSettings);
    };
  }, []);

  // =====================================
  // SAVE LOCATION
  // =====================================

  const saveLocation = (location) => {
    if (!hasValidCoordinates(location)) {
      setLocationMessage(
        "Valid location coordinates nahi mile. Please select another address."
      );
      return;
    }

    const result = checkDelivery(
      location.latitude,
      location.longitude
    );

    const finalLocation = {
      ...location,
      distance: result.distance,
      available: result.available,
      updatedAt: new Date().toISOString(),
    };

    localStorage.setItem(
      "organigoSelectedLocation",
      JSON.stringify(finalLocation)
    );

    setSelectedLocation(finalLocation);

    setMapLocation({
      latitude: Number(finalLocation.latitude),
      longitude: Number(finalLocation.longitude),
    });

    setLocationOpen(false);
    setLocationQuery("");
    setLocationResults([]);
    setLocationMessage("");

    window.dispatchEvent(
      new Event("organigoSelectedAddressUpdated")
    );
  };

  // =====================================
  // SELECT SAVED ADDRESS
  // =====================================

  const selectSavedAddress = async (address) => {
    const token = getToken();

    if (!token) {
      setLocationMessage(
        "Please login to select a saved address."
      );
      return;
    }

    try {
      setSelectingAddressId(address._id);
      setLocationMessage("");

      const response = await fetch(
        `${API_URL}/${address._id}/select`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Unable to select this address."
        );
      }

      setSelectedAddressId(data.selectedAddressId);

      const selected = data.selectedAddress;

      const hasCoordinates =
        selected.latitude !== null &&
        selected.latitude !== undefined &&
        selected.longitude !== null &&
        selected.longitude !== undefined;

      const finalLocation = {
        name: [
          selected.area,
          selected.city,
          selected.state,
        ]
          .filter(Boolean)
          .join(", "),

        fullAddress: [
          selected.houseNo,
          selected.area,
          selected.landmark,
          selected.city,
          selected.state,
          selected.pincode,
        ]
          .filter(Boolean)
          .join(", "),

        latitude: hasCoordinates ? Number(selected.latitude) : null,
        longitude: hasCoordinates ? Number(selected.longitude) : null,

        source: "saved-address",
        addressId: selected._id,
      };

      if (hasCoordinates) {
        const result = checkDelivery(
          selected.latitude,
          selected.longitude
        );

        finalLocation.distance = result.distance;
        finalLocation.available = result.available;
      } else {
        finalLocation.distance = null;
        finalLocation.available = null;
      }

      if (hasCoordinates) {
        localStorage.setItem(
          "organigoSelectedLocation",
          JSON.stringify(finalLocation)
        );

        setMapLocation({
          latitude: Number(selected.latitude),
          longitude: Number(selected.longitude),
        });
      } else {
        localStorage.removeItem("organigoSelectedLocation");
      }

      setSelectedLocation(finalLocation);
      setSavedAddresses(data.addresses || savedAddresses);

      setLocationOpen(false);
      setLocationMessage("");

      window.dispatchEvent(
        new Event("organigoSelectedAddressUpdated")
      );
    } catch (error) {
      console.error("Select Address Error:", error);
      setLocationMessage(error.message);
    } finally {
      setSelectingAddressId(null);
    }
  };

  // =====================================
  // SMART NEARBY LOCATION SEARCH
  // INDIA ONLY
  // =====================================

  useEffect(() => {
    const query = locationQuery.trim();

    if (!locationOpen || query.length < 2) {
      setLocationResults([]);
      return;
    }

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      try {
        setLocationLoading(true);
        setLocationMessage("");

        const referenceLatitude = hasValidCoordinates(selectedLocation)
          ? Number(selectedLocation.latitude)
          : defaultHub.latitude;

        const referenceLongitude = hasValidCoordinates(selectedLocation)
          ? Number(selectedLocation.longitude)
          : defaultHub.longitude;

        const params = new URLSearchParams({
          q: query,
          limit: "20",
          lang: "en",
          lat: String(referenceLatitude),
          lon: String(referenceLongitude),
          zoom: "14",
        });

        const response = await fetch(
          `https://photon.komoot.io/api/?${params}`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          throw new Error("Location search failed");
        }

        const data = await response.json();

        const results = (data.features || [])
          .filter((item) => {
            const properties = item.properties || {};
            const coordinates = item.geometry?.coordinates;

            return (
              properties.countrycode?.toUpperCase() === "IN" &&
              Array.isArray(coordinates) &&
              coordinates.length >= 2
            );
          })
          .map((item, index) => {
            const properties = item.properties || {};

            const [longitude, latitude] =
              item.geometry.coordinates;

            const city =
              properties.city ||
              properties.town ||
              properties.village ||
              properties.county ||
              "";

            const name =
              properties.name ||
              properties.street ||
              properties.suburb ||
              city ||
              "Unknown location";

            const displayName = [
              name,
              properties.street,
              properties.suburb ||
                properties.district ||
                properties.neighbourhood,
              city,
              properties.state,
              properties.postcode,
            ]
              .filter(
                (value, i, arr) =>
                  value && arr.indexOf(value) === i
              )
              .join(", ");

            const distance = getDistanceKm(
              referenceLatitude,
              referenceLongitude,
              latitude,
              longitude
            );

            return {
              place_id:
                properties.osm_id ||
                `${latitude}-${longitude}-${index}`,

              name,
              display_name: displayName,

              lat: String(latitude),
              lon: String(longitude),

              distance,

              address: {
                road: properties.street || "",
                suburb:
                  properties.suburb ||
                  properties.district ||
                  properties.neighbourhood ||
                  "",
                city,
                state: properties.state || "",
                postcode: properties.postcode || "",
              },
            };
          })
          .sort((a, b) => a.distance - b.distance)
          .slice(0, 6);

        setLocationResults(results);

        if (results.length === 0) {
          setLocationMessage(
            "India mein matching location nahi mili. Dusre naam se search karein."
          );
        }
      } catch (error) {
        if (error.name !== "AbortError") {
          console.error("Nearby Location Search Error:", error);

          setLocationResults([]);

          setLocationMessage(
            "Location search unavailable. Please try again."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLocationLoading(false);
        }
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [locationQuery, locationOpen, selectedLocation]);

  // =====================================
  // SELECT MANUAL ADDRESS
  // =====================================

  const selectAddress = (place) => {
    const address = place.address || {};

    const name = [
      address.road,
      address.suburb || address.neighbourhood,
      address.city || address.town || address.village,
      address.state,
      address.postcode,
    ]
      .filter(Boolean)
      .join(", ") || place.display_name;

    saveLocation({
      name,
      fullAddress: place.display_name,
      latitude: Number(place.lat),
      longitude: Number(place.lon),
      source: "manual",
    });
  };

  // =====================================
  // ORGANIGO MAP LOCATION CHANGE
  // =====================================

  const handleMapLocationChange = ({
    latitude,
    longitude,
  }) => {
    setMapLocation({
      latitude: Number(latitude),
      longitude: Number(longitude),
    });
  };

  // =====================================
  // CONFIRM MAP LOCATION
  // =====================================

  const confirmMapLocation = async () => {
    if (
      !mapLocation ||
      !Number.isFinite(mapLocation.latitude) ||
      !Number.isFinite(mapLocation.longitude) ||
      Math.abs(mapLocation.latitude) > 90 ||
      Math.abs(mapLocation.longitude) > 180
    ) {
      setLocationMessage(
        "Please select a valid map location."
      );
      return;
    }

    if (locationLoading) return;

    try {
      setLocationLoading(true);

      setLocationMessage(
        "Finding your selected address..."
      );

      const params = new URLSearchParams({
        format: "jsonv2",
        lat: String(mapLocation.latitude),
        lon: String(mapLocation.longitude),
        addressdetails: "1",
      });

      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?${params}`
      );

      let locationName = "Selected Map Location";

      let fullAddress =
        `${mapLocation.latitude.toFixed(6)}, ${mapLocation.longitude.toFixed(6)}`;

      if (response.ok) {
        const data = await response.json();

        if (data.display_name) {
          fullAddress = data.display_name;

          const address = data.address || {};

          locationName = [
            address.suburb ||
              address.neighbourhood ||
              address.village ||
              address.town ||
              address.city,
            address.state,
          ]
            .filter(Boolean)
            .join(", ") || "Selected Map Location";
        }
      }

      saveLocation({
        name: locationName,
        fullAddress,
        latitude: mapLocation.latitude,
        longitude: mapLocation.longitude,
        source: "map",
      });
    } catch (error) {
      console.error("Map Location Error:", error);

      setLocationMessage(
        "Unable to find address. Please try again."
      );
    } finally {
      setLocationLoading(false);
    }
  };

 const useCurrentLocation = async (automatic = false) => {
  if (locationLoading) return;

  try {
    setLocationLoading(true);

    setLocationMessage(
      "Detecting your accurate GPS location..."
    );

    const {
      latitude,
      longitude,
      accuracy,
    } = await getAccurateLocation();

    const gpsLocation = {
      latitude: Number(latitude),
      longitude: Number(longitude),
    };

    // Move satellite map to current GPS location
    setMapLocation(gpsLocation);

    let locationName = "Current GPS Location";
    let fullAddress = "Address could not be identified";

    try {
      const params = new URLSearchParams({
        format: "jsonv2",
        lat: String(latitude),
        lon: String(longitude),
        addressdetails: "1",
      });

      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?${params}`
      );

      if (response.ok) {
        const data = await response.json();

        if (data.display_name) {
          fullAddress = data.display_name;

          const address = data.address || {};

          locationName = [
            address.suburb ||
              address.neighbourhood ||
              address.village ||
              address.town ||
              address.city,
            address.state,
          ]
            .filter(Boolean)
            .join(", ") || "Current GPS Location";
        }
      }
    } catch (error) {
      console.error("GPS Reverse Geocoding Error:", error);
    }

    const locationData = {
      name: locationName,
      fullAddress,
      latitude: Number(latitude),
      longitude: Number(longitude),
      accuracy,
      source: "gps",
    };

    if (automatic) {
      saveLocation(locationData);
    } else {
      // Keep modal open so customer can adjust entrance pin
      setLocationMessage(
        "GPS location found! Zoom in and move the pin to your main entrance, then confirm."
      );
    }

  } catch (error) {
    console.error("GPS Location Error:", error);

    setLocationMessage(
      error.message ||
        "Unable to detect your current location. Please select your address manually."
    );

    if (automatic) {
      setLocationOpen(true);
    }
  } finally {
    setLocationLoading(false);
  }
};

  // =====================================
  // AUTOMATIC FIRST-VISIT LOCATION
  // =====================================

  useEffect(() => {
    if (!initialAddressCheckComplete) return;

    if (hasValidCoordinates(selectedLocation)) return;

    if (autoLocationStarted.current) return;

    autoLocationStarted.current = true;

    useCurrentLocation(true);
  }, [initialAddressCheckComplete]);

  // =====================================
  // REQUEST ADDRESS ON WHATSAPP
  // =====================================

  const requestAddressOnWhatsApp = () => {
    const message = encodeURIComponent(
      "Hi! I want to place an order on ORGANIGO. Please share your delivery address or live location with me so I can use it for delivery."
    );

    window.open(
      `https://wa.me/?text=${message}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  // =====================================
  // DELIVERY INFORMATION
  // =====================================

  const deliveryText = selectedLocation
    ? selectedLocation.available === true
      ? "Delivery Available"
      : selectedLocation.available === false
        ? "Delivery Not Available"
        : "Verify Location"
    : "Select Location";

  const displayDistance =
    selectedLocation?.distance != null
      ? Number(selectedLocation.distance) < 1
        ? `${Math.round(
            Number(selectedLocation.distance) * 1000
          )} m away`
        : `${Number(selectedLocation.distance).toFixed(1)} km away`
      : "Set delivery location";

  // =====================================
  // OPEN LOCATION MODAL
  // =====================================

  const openLocationModal = () => {
    setLocationOpen(true);
    setLocationMessage("");
    setAccountOpen(false);

    if (hasValidCoordinates(selectedLocation)) {
      setMapLocation({
        latitude: Number(selectedLocation.latitude),
        longitude: Number(selectedLocation.longitude),
      });
    }

    if (user) {
      loadSavedAddresses();
    }
  };

  // =====================================
  // HEADER UI
  // =====================================

  return (
    <header className="Organigo-header">

      <HeaderBanner
        visible={appBannerVisible}
        onClose={closeAppBanner}
      />

      <div className="header-container">

        <HeaderLogo />

        <HeaderLocation
          selectedLocation={selectedLocation}
          deliveryText={deliveryText}
          displayDistance={displayDistance}
          onOpen={openLocationModal}
        />

        <HeaderSearch
          searchQuery={searchQuery}
          onSearch={handleSearch}
          onClear={clearSearch}
          isListening={isListening}
          onVoiceSearch={startVoiceSearch}
        />

        <HeaderCart
          cartCount={cartCount}
          cartTotal={cartTotal}
        />

        <HeaderAccount
          user={user}
          accountOpen={accountOpen}
          setAccountOpen={setAccountOpen}
          accountRef={accountRef}
          onLogout={handleLogout}
        />

        <LocationModal
          locationOpen={locationOpen}
          onClose={() => setLocationOpen(false)}
          locationQuery={locationQuery}
          setLocationQuery={setLocationQuery}
          locationLoading={locationLoading}
          locationMessage={locationMessage}
          locationResults={locationResults}
          onSelectAddress={selectAddress}
          onUseCurrentLocation={useCurrentLocation}
          selectedLocation={selectedLocation}
          user={user}
          addressesLoading={addressesLoading}
          savedAddresses={savedAddresses}
          selectedAddressId={selectedAddressId}
          onSelectSavedAddress={selectSavedAddress}
          selectingAddressId={selectingAddressId}
          mapLocation={mapLocation}
          onMapLocationChange={handleMapLocationChange}
          onConfirmMapLocation={confirmMapLocation}
          onRequestAddress={requestAddressOnWhatsApp}
        />

      </div>
    </header>
  );
}

export default Header;