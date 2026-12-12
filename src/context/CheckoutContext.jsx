
import {
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";

const CheckoutContext = createContext(null);

const STORAGE_KEY = "organigoCheckoutData";

const INITIAL_STATE = {
  selectedAddress: null,
  selectedPaymentMethod: "cod",
  donationSelected: false,
  selectedTip: 0,
  customTip: "",
  showCustomTip: false,
};

function loadCheckoutData() {
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY);

    return saved
      ? { ...INITIAL_STATE, ...JSON.parse(saved) }
      : INITIAL_STATE;
  } catch {
    return INITIAL_STATE;
  }
}

export function CheckoutProvider({ children }) {
  const [checkoutData, setCheckoutData] =
    useState(loadCheckoutData);

  useEffect(() => {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(checkoutData)
    );
  }, [checkoutData]);

  const updateCheckout = (updates) => {
    setCheckoutData((previous) => ({
      ...previous,
      ...updates,
    }));
  };

  const resetCheckout = () => {
    sessionStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem("organigoCartExtras");
    setCheckoutData(INITIAL_STATE);
  };

  return (
    <CheckoutContext.Provider
      value={{
        ...checkoutData,
        updateCheckout,
        resetCheckout,
      }}
    >
      {children}
    </CheckoutContext.Provider>
  );
}

export function useCheckout() {
  const context = useContext(CheckoutContext);

  if (!context) {
    throw new Error(
      "useCheckout must be used inside CheckoutProvider"
    );
  }

  return context;
}
