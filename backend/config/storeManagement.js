const MANAGEMENT_MODES = Object.freeze([
  "SINGLE_PERSON",
  "TEAM",
  "DEPARTMENT"
]);

const DEFAULT_MANAGEMENT_MODE = "TEAM";

function isValidManagementMode(mode) {
  return MANAGEMENT_MODES.includes(mode);
}

function normalizeManagementMode(mode) {
  return isValidManagementMode(mode)
    ? mode
    : DEFAULT_MANAGEMENT_MODE;
}

module.exports = {
  MANAGEMENT_MODES,
  DEFAULT_MANAGEMENT_MODE,
  isValidManagementMode,
  normalizeManagementMode
};
