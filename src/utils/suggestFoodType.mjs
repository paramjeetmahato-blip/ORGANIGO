export function suggestFoodType(name = "") {
  const text = name.toLowerCase();
  if (/\b(vegan|mock|plant[- ]based|eggless|flavou?red|imitation|masala powder)\b/.test(text)) return "";
  if (/\b(non[- ]?veg|chicken|eggs?|meat|mutton|fish|prawns?|shrimp|beef|pork|keema)\b/.test(text)) return "NON_VEG";
  if (/\b(veg|vegetarian|paneer|dal|rajma|chana|aloo|potatoes|spinach|tomatoes|banana|apple|mango|carrot|grapes|idli|vegetables)\b/.test(text)) return "VEG";
  return "";
}
