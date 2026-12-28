
import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext";
import ShopIcon from "./ShopIcon";
import "../styles/customer/FloatingCartV14.css";

export default function FloatingCart() {
  const { cartCount, cartTotal } = useCart();

  if (!cartCount) return null;

  const amount = Number(cartTotal || 0).toLocaleString(
    "en-IN",
    { maximumFractionDigits: 2 }
  );

  return (
    <Link
      to="/cart"
      className="organigo-floating-cart v14-floating-cart"
      aria-label={`View cart, ${cartCount} ${cartCount===1?"item":"items"}, ₹${amount}`}
    >
      <span className="floating-cart-info">
        <span className="floating-cart-icon" aria-hidden="true">
          <ShopIcon name="bag" />
        </span>

        <span>
          <strong>₹{amount}</strong>
          <span className="floating-cart-count">
            {cartCount} {cartCount === 1 ? "item" : "items"}
          </span>
        </span>
      </span>

      <span className="floating-cart-button">
        View cart <span aria-hidden="true">›</span>
      </span>
    </Link>
  );
}
