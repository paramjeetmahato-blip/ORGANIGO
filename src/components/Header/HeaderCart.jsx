import React from "react";
import { Link } from "react-router-dom";

function HeaderCart({ cartCount, cartTotal }) {
  return (
    <Link
      to="/cart"
      className={`header-cart ${
        cartCount > 0 ? "has-items" : "is-empty"
      }`}
      aria-label={`Cart: ${cartCount} items, total ₹${Number(
        cartTotal || 0
      ).toFixed(0)}`}
    >
      <span className="header-cart-icon-wrapper">

        <svg
          className="header-cart-icon"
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

        {cartCount > 0 && (
          <span className="header-cart-badge">
            {cartCount > 99 ? "99+" : cartCount}
          </span>
        )}

      </span>

      <span className="header-cart-info">
        <span className="header-cart-label">
          MY CART
        </span>

        <span className="header-cart-bottom">
          <strong className="header-cart-count">
            {cartCount} {cartCount === 1 ? "Item" : "Items"}
          </strong>

          <span className="header-cart-divider">|</span>

          <strong className="header-cart-total">
            ₹{Number(cartTotal || 0).toFixed(0)}
          </strong>
        </span>
      </span>

      <span className="header-cart-arrow">›</span>
    </Link>
  );
}

export default HeaderCart;
