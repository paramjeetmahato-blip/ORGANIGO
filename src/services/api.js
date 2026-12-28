// ==========================================
// ORGANIGO - CENTRAL API CONFIGURATION
// ==========================================

const API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL ??
  (import.meta.env?.DEV
    ? ""
    : "https://organigo-backend-testing.onrender.com");

export default API_BASE_URL;
