
const products = [
  ["Apple","Seb","सेब"],
  ["Banana","Kela","केला"],
  ["Mango","Aam","आम"],
  ["Grapes","Angoor","अंगूर"],
  ["Orange","Santra","संतरा"],
  ["Papaya","Papita","पपीता"],
  ["Guava","Amrud","अमरूद"],
  ["Watermelon","Tarbooz","तरबूज"],
  ["Pomegranate","Anar","अनार"],
  ["Pineapple","Ananas","अनानास"],
  ["Lychee","Litchi","लीची"],
  ["Potato","Aloo","आलू"],
  ["Onion","Pyaz","Pyaaz","प्याज"],
  ["Tomato","Tamatar","टमाटर"],
  ["Carrot","Gajar","गाजर"],
  ["Cauliflower","Phool Gobhi","फूल गोभी"],
  ["Cabbage","Patta Gobhi","पत्ता गोभी"],
  ["Spinach","Palak","पालक"],
  ["Peas","Matar","मटर"],
  ["Brinjal","Baingan","बैंगन"],
  ["Okra","Bhindi","भिंडी"],
  ["Cucumber","Kheera","खीरा"],
  ["Garlic","Lahsun","लहसुन"],
  ["Ginger","Adrak","अदरक"],
  ["Coriander","Dhaniya","धनिया"],
  ["Mint","Pudina","पुदीना"],
  ["Fenugreek Leaves","Methi","मेथी"],
  ["Lemon","Nimbu","नींबू"],
  ["Capsicum","Shimla Mirch","शिमला मिर्च"],
  ["Beetroot","Chukandar","चुकंदर"],
  ["Radish","Mooli","मूली"],
  ["Bottle Gourd","Lauki","लौकी"],
  ["Bitter Gourd","Karela","करेला"],
  ["Pumpkin","Kaddu","कद्दू"],
  ["Broccoli","ब्रोकली"],
  ["Kiwi","कीवी"],
  ["Avocado","एवोकाडो"],
  ["Dragonfruit","Dragon Fruit","ड्रैगन फ्रूट"],
  ["Zucchini","ज़ुकीनी"],
  ["Coconut","Nariyal","नारियल"]
];

const normalize = value => String(value || "")
  .normalize("NFKC")
  .toLowerCase()
  .trim()
  .replace(/\s+/g, " ");

const index = new Map();

for (const row of products) {
  for (const alias of row) {
    index.set(normalize(alias), row);
  }
}

export function suggestProductInfo(name) {
  const row = index.get(normalize(name));

  if (!row) return null;

  return {
    name: row[0],
    aliases: [...row]
  };
}
