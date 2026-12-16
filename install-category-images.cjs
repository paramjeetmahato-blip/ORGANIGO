const fs = require('node:fs');
const path = require('node:path');
const target = 'src/pages/Home.jsx';
const source = fs.readFileSync(target, 'utf8');
const start = source.indexOf('const CATEGORY_IMAGES = {');
const end = source.indexOf('\n};', start) + 3;
if (start < 0 || end < 3) throw new Error('Category configuration not found; no changes made.');
const mapping = {
  Fruits:'fruits', 'Fresh Fruits':'fruits', Vegetables:'vegetables', 'Fresh Vegetables':'vegetables', Dairy:'dairy', 'Milk & Dairy':'dairy', Juice:'salads-juices', Bakery:'bakery', Snacks:'snacks', Beverages:'beverages', Grocery:'staples', All:'staples', 'Atta, Rice & Dal':'staples', 'Atta Rice & Dal':'staples', 'Oil & Masala':'spices', 'Oil & Spices':'spices', 'Personal Care':'personal-care', Household:'household', 'Household Essentials':'household', 'Cleaning Supplies':'household', 'Pooja Essentials':'pooja', 'Baby Care':'baby-care', Stationery:'stationery', 'Fresh Cut':'fresh-cut', 'Salads & Juices':'salads-juices', 'School Tiffin':'school-tiffin'
};
const config = 'const CATEGORY_IMAGES = '+JSON.stringify(Object.fromEntries(Object.entries(mapping).map(([k,v])=>[k,`/categories/${v}.webp`])),null,2)+';';
const old = 'categoryPictures.get(category) || CATEGORY_IMAGES[category] ||';
const replacement = 'CATEGORY_IMAGES[category] || categoryPictures.get(category) ||';
if (!source.includes(old) && !source.includes(replacement)) throw new Error('Category rendering changed; no changes made.');
const next = (source.slice(0,start)+config+source.slice(end)).replace(old,replacement);
for (const v of new Set(Object.values(mapping))) if (!fs.existsSync(path.join('public','categories',v+'.webp'))) throw new Error('Missing image: '+v);
fs.writeFileSync(target,next);
console.log('ORGANIGO category images configured.');
