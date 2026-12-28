import {cityMatches} from "../utils/cityMatches.mjs";
import {lookupPin,olaSearch} from "../services/maps";
import { shelfFor } from "../utils/storeCatalog";
import { department, isShop } from "../utils/entry.mjs";
import {useBrand} from "../branding/brand";
import { openWhatsAppMessage } from "../utils/whatsapp.mjs";
import {readLocation as getSavedLocation,writeLocation} from "../utils/customerLocation";
import { coverage } from "../utils/deliveryZones";
import { fetchPublicProducts } from "../services/productApi";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";

import {
  getUser,
  getToken,
  clearSession,
} from "../utils/auth";

import { useCart } from "../context/CartContext";
import API_BASE_URL from "../services/api";

import HeaderBanner from "./Header/HeaderBanner";
import HeaderLogo from "./Header/HeaderLogo";
import HeaderLocation from "./Header/HeaderLocation";
import HeaderSearch from "./Header/HeaderSearch";
import HeaderCart from "./Header/HeaderCart";
import HeaderAccount from "./Header/HeaderAccount";
import NotificationCentre from "./notifications/NotificationCentre";
import LocationModal from "./Header/LocationModal";

import getAccurateLocation from "./Header/getAccurateLocation";

import "../styles/header/Header.css";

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

const compactScreen = window.matchMedia("(max-width: 760px)");
function watchScreen(update) {
  compactScreen.addEventListener("change", update);
  return () => compactScreen.removeEventListener("change", update);
}

function Header() {
  const brand = useBrand();
  const navigate = useNavigate();
  const location = useLocation();
  const isAccountPage = location.pathname.startsWith("/account") ||
    ["/my-orders","/addresses","/support"].includes(location.pathname);
  const narrow = useSyncExternalStore(watchScreen, () => compactScreen.matches);
  const [finding,setFinding]=useState(false);
  const compactAccount = narrow && (isAccountPage || /^\/(product|track-order)\//.test(location.pathname));
  const shopHeader = !["/checkout","/signup"].includes(location.pathname);
  const currentShelf = isShop(location.pathname)
    ? department(location.pathname,new URLSearchParams(location.search).get("mode"))?.name || "Fresh"
    : null;
  const searchFromPage = shopHeader && !isShop(location.pathname);
  const searchShop = query => {
    if (query.trim()) navigate("/shop", {state: {accountQuery:query.trim()}});
  };
  const accountRef = useRef(null);
  const recognitionRef = useRef(null);


  const { cartItems, cartTotal } = useCart();

  // =====================================
  // USER
  // =====================================

  const [user, setUser] = useState(getUser);

  // =====================================
  // SEARCH
  // =====================================

  const [searchQuery, setSearchQuery] = useState(location.state?.accountQuery || "");
  const [isListening, setIsListening] = useState(false);
  const [searchProducts, setSearchProducts] = useState([]);

  useEffect(() => {
    const reset = () => setSearchQuery("");
    window.addEventListener("organigoSearchReset", reset);
    return () => window.removeEventListener("organigoSearchReset", reset);
  }, []);

  // LOAD PRODUCT NAMES FOR SEARCH SUGGESTIONS
  useEffect(() => {
    let active = true;
    let requestVersion = 0;

    const loadSearchProducts = async () => {
      const version = ++requestVersion;
      try {
        const list = await fetchPublicProducts();

        if (active && version === requestVersion) setSearchProducts(list);
      } catch (error) {
        console.error("Search Suggestions Error:", error);
      }
    };

    loadSearchProducts();

    // V1482_SEARCH_LOCATION_REFRESH
    let refreshTimer = null;

    const handleProductUpdate = () => {
      requestVersion++;
      setSearchProducts([]);
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(loadSearchProducts,100);
    };

    const handleStorage = event => {
      if (event.key === "organigoCatalogChanged" ||
          event.key === "organigoSelectedLocation" ||
          event.key === "organigoDeliverySettings" ||
          event.key === null) {
        handleProductUpdate();
      }
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener("organigoProductsUpdated", handleProductUpdate);
    window.addEventListener("organigoLocationUpdated", handleProductUpdate);
    window.addEventListener("organigoDeliverySettingsUpdated", handleProductUpdate);
      window.addEventListener("organigoSelectedAddressUpdated", handleProductUpdate);

    return () => {
      active = false;
      window.removeEventListener("storage", handleStorage);
      clearTimeout(refreshTimer);
      window.removeEventListener("organigoProductsUpdated", handleProductUpdate);
      window.removeEventListener("organigoLocationUpdated", handleProductUpdate);
      window.removeEventListener("organigoDeliverySettingsUpdated", handleProductUpdate);
      window.removeEventListener("organigoSelectedAddressUpdated", handleProductUpdate);
    };
  }, []);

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
  useEffect(() => {
    const open = () => setLocationOpen(true);
    window.addEventListener("organigoChooseDelivery", open);
    return () => window.removeEventListener("organigoChooseDelivery", open);
  }, []);

  useEffect(() => {
    if (isShop(location.pathname) && location.state?.openAccountDrawer) {
      const frame = requestAnimationFrame(() => {
        setAccountOpen(Boolean(user));
        navigate("/", { replace: true, state: null });
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [location.pathname, location.state, user, navigate]);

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
const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState(null);

  const [addressesLoading, setAddressesLoading] = useState(false);
  const [selectingAddressId, setSelectingAddressId] = useState(null);

  const [locationLoading, setLocationLoading] = useState(false);
  const [searchingArea, setSearchingArea] = useState(false);
  const [locationMessage, setLocationMessage] = useState("");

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

  const checkDelivery = useCallback((latitude, longitude) => {
    const hub = getHubSettings();

    return coverage(hub,Number(latitude),Number(longitude));
  }, []);

  // =====================================
  // REFRESH USER
  // =====================================

  useEffect(() => {
    const refreshUser = () => {
      setUser(getUser());
    };

    window.addEventListener("organigoAuthChanged", refreshUser);


    return () => {
      window.removeEventListener("organigoAuthChanged", refreshUser);

    };
  }, []);

  // =====================================
  // SAVED ADDRESSES
  // =====================================

  // V1482_AUTO_LOCATION
  const gpsLock = useRef(false);
  const gpsVersion = useRef(0);
  const addressVersion=useRef(0);
  const showAddress = useCallback(address => {
    const {area,city,state,houseNo,floor,landmark,pincode}=address;
    const valid=hasValidCoordinates(address);
    const location={
      name:[area,city,state].filter(Boolean).join(", "),
      fullAddress:[houseNo,floor,area,landmark,city,state,pincode].filter(Boolean).join(", "),
      source:"saved-address", addressId:address._id,
      latitude:valid?Number(address.latitude):null,
      longitude:valid?Number(address.longitude):null,
      ...(valid?checkDelivery(address.latitude,address.longitude):{available:null,distance:null})
    };
    writeLocation(location);
    setSelectedLocation(location);
    window.dispatchEvent(new Event("organigoSelectedAddressUpdated"));
  },[checkDelivery]);

  const loadSavedAddresses = useCallback(async (force=false,signal) => {
    const token=getToken();
    const version=++addressVersion.current;
    if (!token || getUser()?.role!=="customer") {
      setSavedAddresses([]);
      setSelectedAddressId(null);
      setAddressesLoading(false);
      return;
    }
    try {
      setAddressesLoading(true);
      const response=await fetch(API_URL,{
        signal: signal
          ? AbortSignal.any([signal,AbortSignal.timeout(15000)])
          : AbortSignal.timeout(15000),
        cache:"no-store",
        headers:{Authorization:"Bearer "+token}
      });
      const data=await response.json();
      if (version!==addressVersion.current || token!==getToken()) return;
      if (!response.ok) throw new Error(data.message || "Unable to load addresses.");
      const addresses=data.addresses || [];
      const selected=data.selectedAddress || addresses.find(a=>a._id===data.selectedAddressId)
        || addresses.find(a=>a.isDefault) || addresses[0];
      setSavedAddresses(addresses);
      setSelectedAddressId(selected?._id || null);
      const cached=getSavedLocation();
      if (!force && ["gps","manual"].includes(cached?.source)) return;
      if (selected) showAddress(selected);
      else if (cached?.source==="saved-address") {
        writeLocation(null);
        setSelectedLocation(null);
        window.dispatchEvent(new Event("organigoSelectedAddressUpdated"));
      }
    } catch {
      if (!signal?.aborted && version===addressVersion.current) setLocationMessage("Could not load saved addresses. Please try again.");
    } finally {
      if (version===addressVersion.current) setAddressesLoading(false);
    }
  },[showAddress]);

  useEffect(() => {
    const controller=new AbortController();
    const timer = setTimeout(()=>loadSavedAddresses(false,controller.signal), 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [user, loadSavedAddresses]);
  // =====================================
// REFRESH ADDRESS AFTER ADDRESS CHANGES
// =====================================

useEffect(() => {
  const handleAddressChange = () => {
    if (user && getToken()) {
      loadSavedAddresses(true);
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
}, [user, loadSavedAddresses]);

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
    gpsVersion.current++;
    addressVersion.current++;
    clearSession();

    writeLocation(null);
    window.dispatchEvent(
      new Event("organigoSelectedAddressUpdated")
    );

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

    recognition.lang = "en-IN";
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
      if (searchFromPage) return searchShop(spokenText);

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

      // V1482_LOCATION_SYNC
      if (!hasValidCoordinates(saved)) {
        setSelectedLocation(saved || null);
        return;
      }

      if (hasValidCoordinates(saved)) {
        const result = coverage(
          newSettings,
          Number(saved.latitude),
          Number(saved.longitude)
        );

        const updated = {
          ...saved,
          ...result,
          distance: saved.approximate ? null : result.distance,
          available: saved.approximate && result.available
            ? null : result.available
        };

        writeLocation(updated);

        setSelectedLocation(updated);
      }
    };

    window.addEventListener(
      "organigoDeliverySettingsUpdated",
      refreshSettings
    );

    window.addEventListener("organigoLocationUpdated", refreshSettings);

    const syncStorage = event => {
      if (event.key === "organigoSelectedLocation" ||
          event.key === "organigoDeliverySettings" ||
          event.key === null) {
        setSelectedLocation(getSavedLocation());
      }
    };

    window.addEventListener("storage", syncStorage);

    return () => {
      window.removeEventListener(
        "organigoDeliverySettingsUpdated",
        refreshSettings
      );

      window.removeEventListener("organigoLocationUpdated", refreshSettings);
      window.removeEventListener("storage", syncStorage);
    };
  }, []);

  // =====================================
  // SAVE LOCATION
  // =====================================

  const saveLocation = (location) => {
    gpsVersion.current++;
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
      // V1482_PRECISE_DELIVERY
      distance: location.approximate ? null : result.distance,
      available: location.approximate && result.available
        ? null : result.available,
      updatedAt: new Date().toISOString(),
    };

    addressVersion.current++;
    setAddressesLoading(false);
    writeLocation(finalLocation);

    setSelectedLocation(finalLocation);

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
    gpsVersion.current++;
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
          signal: AbortSignal.timeout(15000),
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

      if(token!==getToken()) return;

      if (!data.selectedAddress ||
          String(data.selectedAddress._id) !== String(address._id)) {
        throw new Error("Address confirmation failed.");
      }

      setSelectedAddressId(data.selectedAddressId);
      addressVersion.current++;
      setAddressesLoading(false);
      showAddress(data.selectedAddress);
      setSavedAddresses(data.addresses || savedAddresses);
      setLocationOpen(false);
      setLocationMessage("");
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

    if (!locationOpen || query.length < 2) return;
    const local = cityMatches(query);
    if (local.length) {
      Promise.resolve().then(() => {
        setLocationResults(local);
        setSearchingArea(false);
      });

      if (local.some(place => place.exact)) return;
    }

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      try {
        setSearchingArea(!local.length);
        setLocationMessage("");

        const referenceLatitude = hasValidCoordinates(selectedLocation)
          ? Number(selectedLocation.latitude)
          : defaultHub.latitude;

        const referenceLongitude = hasValidCoordinates(selectedLocation)
          ? Number(selectedLocation.longitude)
          : defaultHub.longitude;

        const suggestions = await olaSearch(query,controller.signal,referenceLatitude,referenceLongitude);
        if (controller.signal.aborted) return;
        if (suggestions.length) {
          setLocationResults([...local,...suggestions].slice(0,6));
          return;
        }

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
          { signal: AbortSignal.any([controller.signal,AbortSignal.timeout(6000)]) }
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
              coordinates.length >= 2 && coordinates.slice(0,2).every(Number.isFinite)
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

        if (controller.signal.aborted) return;
        setLocationResults([...local,...results].slice(0,6));

        if (!local.length && results.length === 0) {
          setLocationMessage(
            "No matching address found. Try another area or PIN code."
          );
        }
      } catch (error) {
        if (!controller.signal.aborted && !local.length && error.name !== "AbortError") {

          setLocationResults([]);

          setLocationMessage(
            "Search is offline. Try a city like Chaibasa, use GPS or select a saved address."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearchingArea(false);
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
      name: place.approximate ? place.name + " · City centre" : name,
      fullAddress: place.display_name,
      latitude: Number(place.lat),
      longitude: Number(place.lon),
      source: "manual",
      approximate: Boolean(place.approximate),
    });
  };


 const useCurrentLocation = async (automatic = false) => {
  if (gpsLock.current) return;
   gpsLock.current = true;
   const version = ++gpsVersion.current;
   const token = getToken();

  try {
    setLocationLoading(true);

    setLocationMessage("");

    const {
      latitude,
      longitude,
      accuracy,
    } = await getAccurateLocation();

    if (version !== gpsVersion.current || token !== getToken()) return;

    let locationName = "Current GPS Location";
    let fullAddress = "Address could not be identified";

    try {
      const data = await lookupPin(latitude,longitude);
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
    } catch (error) {
      console.error("GPS Reverse Geocoding Error:", error);
    }

    const locationData = {
      name: locationName,
      fullAddress,
      latitude: Number(latitude),
      longitude: Number(longitude),
      accuracy,
      source: automatic ? "auto-gps" : "gps",
    };

    if (version !== gpsVersion.current || token !== getToken()) return;
    saveLocation(locationData);

  } catch (error) {
    if (version !== gpsVersion.current || token !== getToken()) return;
    console.error("GPS Location Error:", error);

    setLocationMessage(
      error.message ||
        "Unable to detect your current location. Please select your address manually."
    );

    if (automatic) {
      setLocationOpen(true);
    }
  } finally {
    gpsLock.current = false;
    setLocationLoading(false);
  }
};

  // =====================================
  // REQUEST ADDRESS ON WHATSAPP
  // =====================================

  const autoLocationRef = useRef(null);

  useEffect(() => {
    autoLocationRef.current = useCurrentLocation;
  });

  useEffect(() => {
    const request = () => {
      if (hasValidCoordinates(getSavedLocation())) return;
      if (getToken()) {
        setLocationOpen(true);
        return;
      }
      autoLocationRef.current?.(true);
    };

    window.addEventListener("organigoAutoLocation", request);

    const invalidateGps = () => {
      gpsVersion.current++;
    };

    return () => {
      invalidateGps();
      window.removeEventListener("organigoAutoLocation", request);
    };
  }, []);

  const requestAddressOnWhatsApp = () => {
    openWhatsAppMessage("Hi! I want to place an order on "+brand.name+". Please share your delivery address or live location with me so I can use it for delivery.");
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
    setLocationQuery("");
    setLocationResults([]);
    setSearchingArea(false);
    setLocationMessage("");
    setAccountOpen(false);


    if (user) {
      loadSavedAddresses();
    }
  };

  // =====================================
  // HEADER UI
  // =====================================

  const locationDialog = (
        <LocationModal
          locationOpen={locationOpen}
          onClose={() => setLocationOpen(false)}
          locationQuery={locationQuery}
          setLocationQuery={value => {
            setLocationMessage("");
            setLocationResults([]);
            setSearchingArea(value.trim().length >= 2);
            setLocationQuery(value);
          }}
          searchingArea={searchingArea}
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
          onRequestAddress={requestAddressOnWhatsApp}
        />
  );
  if (compactAccount) {
    const overview = /^\/account\/?$/.test(location.pathname);
    const shopBack = overview || location.pathname.startsWith("/product/");
    return <header className="customer-section-bar">
      <div className="section-bar-main account-tools">
        <Link aria-label={shopBack ? "Shop" : "My account"} to={shopBack ? "/shop" : location.pathname.startsWith("/track-order/") ? "/account/orders" : "/account"}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
        </Link>
        <HeaderLocation storefront expanded={locationOpen}
          selectedLocation={selectedLocation} deliveryText={deliveryText}
          displayDistance={displayDistance} onOpen={openLocationModal} />
        <button aria-label="Search products" onClick={()=>setFinding(!finding)} aria-expanded={finding}>
          <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
        </button>


      </div>
      {finding && <form className="account-find" role="search" onSubmit={e=>{e.preventDefault();searchShop(searchQuery)}}>
        <input autoFocus type="search" aria-label="Search products" placeholder="Search groceries" value={searchQuery} onChange={e=>setSearchQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Escape")setFinding(false)}}/>
        <button disabled={!searchQuery.trim()}>Search</button>
      </form>}
      {locationDialog}
    </header>;
  }

  return (
    <header className={shopHeader ? "Organigo-header shop-header" : "Organigo-header"}>

      <HeaderBanner
        visible={appBannerVisible && !shopHeader}
        onClose={closeAppBanner}
      />

      <div className="header-container">

        <HeaderLogo />

        <HeaderLocation
          storefront={shopHeader}
          expanded={locationOpen}
          selectedLocation={selectedLocation}
          deliveryText={deliveryText}
          displayDistance={displayDistance}
          onOpen={openLocationModal}
        />

        <HeaderSearch
          key={location.pathname}
          storefront={shopHeader}
          searchQuery={searchQuery}
          products={currentShelf ? searchProducts.filter(p=>shelfFor(p.category || "",p.categoryId?.department)===currentShelf) : searchProducts}
          onSubmitQuery={searchFromPage ? searchShop : undefined}
          onSearch={handleSearch}
          onClear={clearSearch}
          isListening={isListening}
          onVoiceSearch={startVoiceSearch}
        />

        {!narrow && <HeaderCart
          cartCount={cartCount}
          cartTotal={cartTotal}
        />}

        <div className="customer-header-actions">
          {!narrow && user?.role === "customer" && getToken() && (
            <NotificationCentre audience="customer"/>
          )}

        <HeaderAccount
          user={user}
          accountOpen={accountOpen}
          setAccountOpen={setAccountOpen}
          accountRef={accountRef}
          onLogout={handleLogout}
        />

        </div>

        {locationDialog}

      </div>
    </header>
  );
}

export default Header;