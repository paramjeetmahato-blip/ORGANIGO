
"use strict";

const City = require("../models/City");
const CityMembership = require("../models/CityMembership");

const {
  matchesActiveCityMembership
} = require("./portalStorePolicy");

async function resolveCityAccess(user, session = null) {
  if (!user || user.role !== "admin" ||
      !/^[a-f0-9]{24}$/i.test(String(user.userId || ""))) {
    throw Object.assign(Error("Staff access required."), {
      status: 403
    });
  }

  const memberships = await CityMembership.find({
    userId: user.userId,
    role: "OPERATIONS_MANAGER"
  }).session(session).lean();

  if (!memberships.length) {
    return {
      managed: user.staffAccessMode === "CITY_MANAGED",
      cityIds: []
    };
  }

  if (user.portal !== "operations") {
    return {
      managed: true,
      cityIds: []
    };
  }

  const active = memberships.filter(
    member => member.status === "ACTIVE"
  );

  if (!active.length) {
    return {
      managed: true,
      cityIds: []
    };
  }

  const cities = await City.find({
    _id: { $in: active.map(member => member.cityId) },
    status: "ACTIVE"
  }).session(session).lean();

  const cityIds = cities.filter(city =>
    active.some(member =>
      matchesActiveCityMembership(
        member, city, user.userId
      )
    )
  ).map(city => city._id);

  return {
    managed: true,
    cityIds
  };
}

module.exports = { resolveCityAccess };
