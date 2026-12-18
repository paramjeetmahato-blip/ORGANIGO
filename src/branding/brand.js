import { createContext, useContext } from "react";
import defaults from "../../backend/config/brandDefaults.json";
export const BrandContext = createContext(defaults);
export const useBrand = () => useContext(BrandContext);
