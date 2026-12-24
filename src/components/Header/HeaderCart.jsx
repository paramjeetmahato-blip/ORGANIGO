
import { Link, useLocation } from "react-router-dom";

export default function HeaderCart({ cartCount, cartTotal }) {
  const location = useLocation();
  const count = Number(cartCount || 0);

  const amount = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(Number(cartTotal || 0));

  return (
    <Link
      to="/cart" state={{ cartOrigin: location }}
      className="header-cart v144-desktop-cart"
      aria-label={`Cart: ${count} items, ${amount}`}
    >
      <svg
        width="23"
        height="23"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="9" cy="21" r="1" />
        <circle cx="20" cy="21" r="1" />
        <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
      </svg>

      <span className="v144-cart-copy">
        {count > 0 ? (
          <>
            <small>{count} {count === 1 ? "item" : "items"}</small>
            <strong>{amount}</strong>
          </>
        ) : (
          <strong>My Cart</strong>
        )}
      </span>
    </Link>
  );
}
