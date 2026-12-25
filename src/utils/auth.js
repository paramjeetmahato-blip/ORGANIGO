// =====================================
// ORGANIGO TAB-WISE AUTHENTICATION
// =====================================

// GET CURRENT TAB TOKEN
export const getToken = () => {
  return sessionStorage.getItem("organigoToken");
};

// GET CURRENT TAB USER
export const getUser = () => {
  try {
    return JSON.parse(
      sessionStorage.getItem("organigoUser") || "null"
    );
  } catch {
    return null;
  }
};

// SAVE LOGIN SESSION
export const saveSession = (token, user) => {
  const previous=getUser();

  const identity=value=>JSON.stringify([
    value?.role,
    value?._id || value?.id || value?.userId || value?.phone
  ]);

  if(identity(previous)!==identity(user)){
    sessionStorage.removeItem("organigoSelectedLocation");
    sessionStorage.removeItem("organigoCartExtras");
  }
  // Remove old shared login data
  localStorage.removeItem("organigoToken");
  localStorage.removeItem("organigoUser");

  // Save only in current browser tab
  sessionStorage.setItem("organigoToken", token);

  // Initialize activity only for a new Super Admin login.
  if (user?.role === "superadmin") {
    sessionStorage.setItem(
      "organigoAdminLastActivity",
      String(Date.now())
    );
  } else {
    sessionStorage.removeItem("organigoAdminLastActivity");
  }
  sessionStorage.setItem(
    "organigoUser",
    JSON.stringify(user)
  );

  window.dispatchEvent(
    new Event("organigoAuthChanged")
  );
};

// CLEAR CURRENT TAB SESSION
export const clearSession = () => {
  sessionStorage.removeItem("organigoSelectedLocation");
  sessionStorage.removeItem("organigoCartExtras");
  sessionStorage.removeItem("organigoToken");
  sessionStorage.removeItem("organigoAdminLastActivity");
  sessionStorage.removeItem("organigoUser");

  window.dispatchEvent(
    new Event("organigoAuthChanged")
  );
};