const test = require("node:test");
const assert = require("node:assert/strict");
const User = require("../models/User");
const router = require("../routes/Addresses");
const add = router.stack.find(layer => layer.route?.methods.post && layer.route.path === "/").route.stack.at(-1).handle;

for (const selectForDelivery of [true, false]) {
  test("Adding an address with selectForDelivery=" + selectForDelivery, async () => {
    const user = new User({ addresses: [{ label: "Home", isDefault: true }] });
    const first = user.addresses[0]._id;
    user.selectedAddressId = first;
    let saved;
    user.save = async () => { saved = String(user.selectedAddressId); };
    const body = { fullName: "Test", houseNo: "4", area: "Market", city: "Chaibasa",
      pincode: "833201", latitude: 22.55, longitude: 85.8, selectForDelivery };
    let status;
    const res = { status(code) { status = code; return this; }, json(data) { return data; } };
    const result = await add({ user, body }, res);
    assert.equal(status, 201);
    assert.equal(saved, String(selectForDelivery ? user.addresses[1]._id : first));
    assert.equal(String(result.selectedAddress._id), saved);
    assert.equal(user.addresses[0].isDefault, true);
  });
}
