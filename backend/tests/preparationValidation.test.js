const test = require("node:test");
const assert = require("node:assert/strict");

const {
  validatePreparationOptions,
} = require("../utils/preparationValidation");

const valid = {
  name: "Chopped",
  code: "CHOPPED",
  chargePaise: 1500,
  chargeBasis: "PER_KG",
  preparationTimeMinutes: 10,
};

test("Accept valid preparation option", () => {
  assert.equal(
    validatePreparationOptions([valid], "GRAM")[0].chargePaise,
    1500
  );
});

test("Reject negative cutting charge", () => {
  assert.throws(() => validatePreparationOptions(
    [{...valid, chargePaise: -100}], "GRAM"
  ));
});

test("Reject duplicate preparation codes", () => {
  assert.throws(() =>
    validatePreparationOptions([valid, valid], "GRAM")
  );
});

test("Reject incompatible charge basis", () => {
  assert.throws(() =>
    validatePreparationOptions([valid], "PIECE")
  );
});

test("Reject fractional paise", () => {
  assert.throws(() => validatePreparationOptions(
    [{...valid, chargePaise: 10.5}], "GRAM"
  ));
});

test("Reject invalid preparation time", () => {
  assert.throws(() => validatePreparationOptions(
    [{...valid, preparationTimeMinutes: -5}], "GRAM"
  ));
});

test("Reject object injection", () => {
  assert.throws(() => validatePreparationOptions(
    [{...valid, name: {$ne: null}}], "GRAM"
  ));
});

test("Reject invalid active status", () => {
  assert.throws(() => validatePreparationOptions(
    [{...valid, isActive: "true"}], "GRAM"
  ));
});

test("Reject charge on whole product", () => {
  assert.throws(() => validatePreparationOptions(
    [{...valid, code: "WHOLE"}], "GRAM"
  ));
});

test("Reject excessive preparation options", () => {
  assert.throws(() =>
    validatePreparationOptions(Array(31).fill(valid), "GRAM")
  );
});
