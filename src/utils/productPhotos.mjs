// Curated Pexels photo IDs. Only matched items request an image.
const photos = new Map();
for (const line of `102104 apple|red apple|apples|seb|सेब
30638162 banana|bananas|kela|kele|केला
2294471 mango|mangoes|aam|आम
708777 grapes|grape|angoor|अंगूर
4185911 strawberry|strawberries
6757428 orange|oranges|santra|संतरा
4195510 pineapple|ananas|अनानास
25482631 watermelon|tarbuj|tarbooj|तरबूज
14617820 guava|amrud|amrood|अमरूद
33004189 coconut|nariyal|नारियल
5755490 pomegranate|anar|अनार
5507722 papaya|papita|पपीता
6316511 kiwi|kiwis
14454162 pear|pears
35595249 potato|potatoes|aloo|alu|आलू
7890164 onion|red onion|onions|pyaz|pyaaz|प्याज
10575007 tomato|tomatoes|tamatar|टमाटर
6740689 carrot|carrots|gajar|गाजर
7629862 cauliflower|phool gobhi|gobi|gobhi|फूल गोभी
13782643 cabbage|patta gobhi|पत्ता गोभी
1367232 lemon|lemons|nimbu|नींबू
4963603 garlic|lahsun|lehsun|लहसुन
20234970 ginger|adrak|अदरक
10684593 eggplant|eggplants|brinjal|baingan|बैंगन
35252800 spinach|palak|पालक
20088835 green chili|green chilli|green chillies|hari mirch|हरी मिर्च
8755152 cucumber|kheera|khira|खीरा
31930179 broccoli
7511807 capsicum|green bell pepper|shimla mirch|शिमला मिर्च
33893320 beetroot|beets|chukandar
10680448 peas|matar|green peas|मटर
7459353 mushroom|mushrooms
3866618 coriander|coriander leaves|dhaniya|धनिया
248412 milk|doodh|dudh|दूध
7900221 egg|eggs|anda|ande|अंडा
8599584 brown bread
17502263 rice|chawal|चावल
7771998 almonds|almond|badam|बादाम
33653865 cashew|cashews|kaju|काजू
8679601 orange juice
15495552 sandwich
4869430 green salad`.split("\n")) {
  const id = line.split(" ")[0];
  for (const alias of line.slice(id.length + 1).split("|")) photos.set(alias,id);
}

const normalize = value => String(value || "").normalize("NFKC").toLowerCase()
  .replace(/\b\d+(?:\.\d+)?\s*(?:kg|gm|g|ml|l|litre|pcs|pc|pack)\b/g," ")
  .replace(/[^\p{L}\p{M}\p{N}]+/gu," ").trim();

export function matchPhoto(name, products = []) {
  const key = normalize(name);
  if (!key) return null;
  const exactName = value => String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/(\d)\s+(?=(?:kg|gm|g|ml|l|litre|pcs|pc|pack)\b)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

  const existing = products.find(
    p => p.image && exactName(p.name) === exactName(name)
  );
  if (existing) return {src:existing.image, label:"From your store"};
  const simple = key.split(" ").filter(word => !/^(fresh|organic|local|farm|ripe|premium|kashmiri|shimla|indian|large|small|desi|regular|big|medium|फ्रेश)$/.test(word)).join(" ");
  const id = photos.get(key) || photos.get(key.replace(/^(fresh |organic |local |farm )+/,"")) || photos.get(simple);
  if (!id) return null;
  return {src:"https://images.pexels.com/photos/"+id+"/pexels-photo-"+id+".jpeg?auto=compress&fit=crop&w=520&h=520", label:"Suggested photo"};
}

export function inventoryMatch(product,query,filter) {
  const needle = query.trim().toLowerCase();
  return [product.name,product.sku,product.barcode,product.category].some(v=>String(v||"").toLowerCase().includes(needle))
    && (!filter || (filter==="missing" ? !product.image : Number(product.stock||0) <= (filter==="empty" ? 0 : 5)));
}
