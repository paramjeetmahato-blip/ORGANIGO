import { useState } from "react";
import { Link } from "react-router-dom";

const guides = {
  Fresh: {
    intro: "Compare fruit, vegetables and ready-to-cook packs by net weight. Open a pack to choose how you want it prepared.",
    tips: [
      ["Whole or cut?", "Choose whole produce for later or select a peeled, sliced or diced pack for your next meal."],
      ["Compare pack sizes", "Two 250 g packs give you 500 g. Check the preparation and price before comparing them with a whole 500 g pack."]
    ],
    question: "Is the cutting fee included?",
    answer: "Yes. The listed pack price includes its preparation fee. Open the pack to see the fee and any savings for larger quantities."
  },
  Kitchen: {
    intro: "Browse meals, tiffins, snacks and drinks. Compare portions and check the kitchen or restaurant name before ordering.",
    tips: [
      ["Choose a portion", "Check the number of pieces or the drink volume beside the price. Open a combo to see what comes with it."],
      ["Dietary needs", "If ingredient or allergy information is missing, confirm it with the kitchen before ordering."]
    ],
    question: "Does ordering a tiffin start a subscription?",
    answer: "No. A tiffin added to your cart is for this order only."
  },
  Mart: {
    intro: "Compare pantry staples, dairy, snacks and household essentials by pack size and store.",
    tips: [
      ["Check the pack", "Compare the same weight or volume across brands. For multipacks, check how many units are included."],
      ["Review your basket", "Open a listing to check its details and select the quantity you need."]
    ],
    question: "Is the price for one piece or the whole pack?",
    answer: "The price applies to the full pack described in that row. Adding another pack increases the quantity in your cart."
  },
  "Fruits & Vegetables": {
    intro: "Planning a sabzi, a salad or a fruit bowl? Start with the dish, then compare pack weights before you add anything to your basket.",
    tips: [
      ["Everyday cooking", "Look under Root Vegetables for potatoes and carrots. Pair them with leafy greens and finish with herbs like coriander."],
      ["Fruit bowls", "Try seasonal fruit as a base. Citrus and berries add a tart note to sweeter fruits such as mango and banana."],
      ["Buying by weight", "Two 500 g packs make 1 kg. For produce sold by the piece, check the count on the card."]
    ],
    question: "Where can I find sliced fruit?",
    answer: "Choose Fresh Cut & Salads and open Cut Fruits. Whole fruits are listed here."
  },
  "Fresh Cut & Salads": {
    intro: "Choose chopped ingredients for cooking or a salad for a quick meal. Check the product description for the cut, ingredients and pack size.",
    tips: [
      ["For the pan", "Choose Curry Mix for a gravy, Sabji Mix for a dry dish or Stir Fry Mix for a quick sauté."],
      ["For a bowl", "Compare fruit, vegetable, sprout and protein salads. Open the product to see what the store includes."],
      ["For snacking", "Look under Cut Fruits for smaller portions. Compare the net weight of each pack."]
    ],
    question: "Does every salad come with dressing?",
    answer: "Dressings and toppings vary by product. Check the item details or ask the store before ordering."
  },
  "Juices & Beverages": {
    intro: "Browse fruit juices, shakes, smoothies, tea and coffee. Compare serving sizes in millilitres as well as the price per drink.",
    tips: [
      ["Fruit juices", "Pick a single fruit like orange or watermelon, or look under Mixed Fruit Juice for blends."],
      ["Shakes and smoothies", "Check the base and ingredients in the product details. A shake and a juice with the same fruit can have different ingredients."],
      ["Tea and coffee", "Choose from hot and cold options using the filters. Open the item to check the serving size."]
    ],
    question: "Can I order a drink without added sugar?",
    answer: "Look for an option explicitly marked without added sugar. If the listing is unclear, check with the store."
  },
  "School Tiffin": {
    intro: "Plan a school lunch by comparing the contents of each box. Choose a full meal, a sandwich or a smaller snack for a short break.",
    tips: [
      ["Breakfast and short breaks", "Browse Breakfast and Healthy Snacks for individual portions."],
      ["Lunch boxes", "Open Lunch Box or Packed Meals to check the main dish, sides and portion size."],
      ["Combos and wraps", "Compare the items in a combo with individual rolls, wraps and sandwiches before ordering."]
    ],
    question: "Does a tiffin order repeat every school day?",
    answer: "Adding a box to your cart places it in this order only. Check the delivery address and timing before placing the order."
  }
};

const rupees = new Intl.NumberFormat("en-IN", {style:"currency",currency:"INR",minimumFractionDigits:0,maximumFractionDigits:2});
export default function CatalogGuide({ title, products, options }) {
  const guide = guides[title];
  const [query, setQuery] = useState("");
  const terms = query.trim().toLowerCase().split(/\s+/);
  const rows = products.flatMap(item => {
    const packs = item.packs?.length ? item.packs.filter(p => p.stock > 0) : [null];
    return packs.map(pack => ({
      item, pack, unit: pack?.unit || item.quantity || item.unit,
      price: pack?.price ?? item.price
    }));
  });
  const matches = rows.filter(({item, unit}) => {
    const text = [item.name, item.brand, item.storeName, unit].join(" ").toLowerCase();
    return terms.every(term => text.includes(term));
  });
  return <section className="catalog-guide" aria-label="Buying guide">
    <div className="buying-notes">
      <header className="notes-cover">
        <img src={"/categories/" + ({Fresh:"vegetables.webp",Kitchen:"school-tiffin.webp",Mart:"staples.webp"}[title] || "market.jpg")} alt="" loading="lazy" />
        <span>Buying guide</span>
        <h2>{{Fresh:"Choosing fresh produce", Kitchen:"Ordering from the kitchen", Mart:"Shopping for essentials"}[title] || "Buy " + title + " online"}</h2>
      </header>
      <p>{guide?.intro || "Compare the available packs, prices and stores for your delivery address. Open a product to check its details before adding it to your cart."}</p>
      {guide && <><h3>How to choose</h3>
        {guide.tips.map(([label, text]) => <p className="guide-tip" key={label}><strong>{label}</strong> {text}</p>)}</>}
      {!guide && options.length > 0 && <p>Explore {options.map(item => item.name).join(", ")}.</p>}
      <h3>Frequently asked questions</h3>
      {guide && <details><summary>{guide.question}</summary><p>{guide.answer}</p></details>}
      <details><summary>Why does availability change?</summary><p>Products depend on your delivery location and the stock available at nearby stores. Select your address to see what you can order.</p></details>
      <details><summary>Where can I check the final total?</summary><p>Review your cart for quantities, item prices and any additional charges before placing your order.</p></details>
    </div>
    {rows.length > 0 && <div className="catalog-rates" id="catalog-prices" tabIndex={-1}>
      <h3>{title} price list</h3>
      <p>Choose a pack to see product details and offers.</p>
      <input type="search" aria-label="Search the price list" placeholder="Search by product, pack or store"
        value={query} onChange={event => setQuery(event.target.value)} />
      <small role="status">{query ? matches.length + " of " : ""}{rows.length} pack options</small>
      <div className="rate-scroll" tabIndex={0} role="region" aria-label={title + " prices"}>
        <table aria-label={title + " price list"}>
          <thead><tr><th scope="col">Product &amp; pack</th><th scope="col">Price</th></tr></thead>
          <tbody>{matches.map(({item,pack,unit,price}) => {
            const seller = item.requestedStoreId;
            return <tr key={[item.id, seller, pack?.id].join(":")}>
              <td><Link to={"/product/" + item.id + (seller ? "?seller=" + encodeURIComponent(seller) : "")}
                state={{product:item, packId:pack?.id}}>
                {item.name}
                <small>{[unit,item.storeName].filter(Boolean).join(" \u00b7 ")}</small>
              </Link></td>
              <td>{rupees.format(price)}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      {!matches.length && <button type="button" onClick={() => setQuery("")}>No matches. Show all packs</button>}
    </div>}
  </section>;
}
