function normalize(value) {
  return typeof value === "string"
    ? value.trim().replace(/\s+/g, " ").toLowerCase()
    : "";
}

function matchesCityAddress(address, city) {
  const pairs = [
    [address?.city, city?.cityName],
    [address?.district, city?.district],
    [address?.state, city?.state]
  ];

  return pairs.every(([left, right]) => {
    const a = normalize(left);
    const b = normalize(right);

    return Boolean(a && b && a === b);
  });
}

function isAssignableCity(city) {
  return Boolean(city &&
    ["PLANNED", "ACTIVE"].includes(city.status));
}

function isManagingBranch(branch) {
  return Boolean(branch &&
    branch.isActive === true &&
    ["OWN", "FRANCHISE"].includes(branch.branchType));
}

module.exports = {
  matchesCityAddress,
  isAssignableCity,
  isManagingBranch
};
