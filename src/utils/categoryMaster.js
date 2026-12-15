// Shared starter taxonomy. Existing database categories remain authoritative.
export const categoryMaster = [
["Fruits","fruits","Fresh Fruits","apple mango banana grapes papaya orange guava amrud seb aam kela सेब आम केला अंगूर पपीता"],
["Vegetables","vegetables","Root Vegetables","potato carrot radish beetroot aloo gajar muli आलू गाजर मूली"],
["Vegetables","vegetables","Fresh Vegetables","tomato onion cabbage cauliflower spinach brinjal okra tamatar pyaz gobhi bhindi टमाटर प्याज भिंडी"],
["Dairy","dairy","Milk","milk doodh दूध"],
["Dairy","dairy","Paneer & Curd","paneer curd dahi butter cheese पनीर दही"],
["Atta, Rice & Dal","staples","Atta","atta flour aashirvaad आटा"],
["Atta, Rice & Dal","staples","Rice & Pulses","rice dal chawal moong masoor chana चावल दाल"],
["Oil & Masala","spices","Cooking Oil","oil tel तेल"],
["Oil & Masala","spices","Spices","masala turmeric haldi chilli salt नमक हल्दी"],
["Bakery","bakery","Bread & Biscuits","bread biscuit rusk toast"],
["Snacks","snacks","Namkeen & Chips","chips namkeen mixture"],
["Instant Food","snacks","Noodles","maggi noodles"],
["Beverages","beverages","Tea & Coffee","tea coffee chai चाय"],
["Personal Care","personal-care","Oral Care","colgate toothpaste toothbrush"],
["Personal Care","personal-care","Bath & Hair Care","soap shampoo"],
["Household Essentials","household","Laundry Care","surf excel detergent washing powder"],
["Household Essentials","household","Cleaning Supplies","dishwash cleaner"],
["Pooja Essentials","pooja","Incense & Pooja","agarbatti dhoop kapoor"],
["Baby Care","baby-care","Diapers & Wipes","pampers diaper diapers wipes"],
["Stationery","stationery","School Supplies","pen pencil notebook"],
["Fresh Cut","fresh-cut","Cut Produce","fresh cut pre cut chopped"],
["Salads & Juices","salads-juices","Fresh Salads & Juices","salad juice"],
["School Tiffin","school-tiffin","Packed Meals","tiffin lunchbox"]
];
const normalize = value => String(value || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu," ").trim();
const parentId = c => String(c.parentCategory?._id || c.parentCategory || "");
export function suggestCategory(name, categories, allowedParents) {
  const words = " " + normalize(name) + " ";
  const matches = categoryMaster.filter(row => row[3].split(" ").some(word => words.includes(" " + normalize(word) + " ")));
  const parents = [...new Set(matches.map(row => row[0]))];
  if (parents.length !== 1) return null;
  const parent = allowedParents.find(c => normalize(c.name) === normalize(parents[0]));
  if (!parent) return null;
  const children = [...new Set(matches.map(row => row[2]))];
  const child = children.length === 1 && categories.find(c => c.isActive && parentId(c) === String(parent._id) && normalize(c.name) === normalize(children[0]));
  return {categoryId:String(parent._id),subCategoryId:child ? String(child._id) : ""};
}
