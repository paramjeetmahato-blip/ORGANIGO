import { Link } from "react-router-dom";

const guides = {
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
  return <section className="catalog-guide" aria-label="Buying guide">
    <div>
      <h2>Buy {title} online</h2>
      <p>{guide?.intro || "Compare the available packs, prices and stores for your delivery address. Open a product to check its details before adding it to your cart."}</p>
      {guide && <><h3>How to choose</h3>
        {guide.tips.map(([label, text]) => <p key={label}><strong>{label}</strong> {text}</p>)}</>}
      {!guide && options.length > 0 && <p>Explore {options.map(item => item.name).join(", ")}.</p>}
      <h3>Frequently asked questions</h3>
      {guide && <details><summary>{guide.question}</summary><p>{guide.answer}</p></details>}
      <details><summary>Why does availability change?</summary><p>Products depend on your delivery location and the stock available at nearby stores. Select your address to see what you can order.</p></details>
      <details><summary>Where can I check the final total?</summary><p>Review your cart for quantities, item prices and any additional charges before placing your order.</p></details>
    </div>
    {products.length > 0 && <div className="catalog-rates">
      <h3>{title} price list</h3>
      <p>Showing in-stock items for the current selection.</p>
      <table><thead><tr><th>Item and pack</th><th>Price</th></tr></thead>
        <tbody>{products.map(item => <tr key={item.id}><td><Link to={"/product/"+item.id} state={{product:item}}>{item.name}</Link>
          <small>{[item.quantity,item.storeName].filter(Boolean).join(" · ")}</small></td>
          <td>{rupees.format(item.price)}</td></tr>)}</tbody>
      </table>
    </div>}
  </section>;
}
