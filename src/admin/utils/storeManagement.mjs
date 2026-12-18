export const managementModes = Object.freeze([
  {
    value:"SINGLE_PERSON",
    label:"Single Person Management",
    description:"One authorized person manages daily store operations."
  },
  {
    value:"TEAM",
    label:"Team Management",
    description:"Employees can manage multiple assigned responsibilities."
  },
  {
    value:"DEPARTMENT",
    label:"Department Management",
    description:"Dedicated employees manage assigned departments."
  }
]);

export function managementModeLabel(mode) {
  return managementModes.find(item => item.value === mode)
    ?.label || "Team Management";
}
