const STORE_TYPES = Object.freeze([
  "OWN",
  "FRANCHISE",
  "PARTNER"
]);

function parseStoreOverviewQuery(query = {}) {
  const {
    page = "1",
    limit = "25",
    type = "ALL",
    status = "ALL",
    search = ""
  } = query;

  if (
    typeof page !== "string" ||
    typeof limit !== "string" ||
    !/^\d+$/.test(page) ||
    !/^\d+$/.test(limit)
  ) {
    throw new Error("Invalid pagination.");
  }

  const pageNumber = Number(page);
  const pageSize = Number(limit);

  if (
    !Number.isSafeInteger(pageNumber) ||
    !Number.isSafeInteger(pageSize) ||
    pageNumber < 1 ||
    pageNumber > 1000 ||
    pageSize < 1 ||
    pageSize > 100
  ) {
    throw new Error("Invalid pagination range.");
  }

  if (type !== "ALL" && !STORE_TYPES.includes(type)) {
    throw new Error("Invalid store type.");
  }

  if (!["ALL", "ACTIVE", "INACTIVE"].includes(status)) {
    throw new Error("Invalid store status.");
  }

  if (typeof search !== "string" || search.length > 100) {
    throw new Error("Invalid store search.");
  }

  const filter = {};

  if (type !== "ALL") {
    filter.branchType = type;
  }

  if (status !== "ALL") {
    filter.isActive = status === "ACTIVE";
  }

  const term = search.trim();

  if (term) {
    const escaped = term.replace(
      /[.*+?^$\x7b\x7d()|\x5b\x5d\\]/g,
      character => "\\" + character
    );

    const regex = new RegExp(escaped, "i");

    filter.$or = [
      { branchName: regex },
      { branchCode: regex },
      { "address.city": regex },
      { "address.district": regex },
      { "address.state": regex }
    ];
  }

  return {
    filter,
    page: pageNumber,
    limit: pageSize,
    skip: (pageNumber - 1) * pageSize
  };
}

module.exports = {
  STORE_TYPES,
  parseStoreOverviewQuery
};
