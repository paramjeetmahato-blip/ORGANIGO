import React from "react";
import { Link } from "react-router-dom";

function HeaderLogo() {
  return (
    <Link to="/" className="organigo-header-logo">
      <img
        src="/organigo-final.png"
        alt="ORGANIGO"
        className="organigo-header-logo-image"
      />
    </Link>
  );
}

export default HeaderLogo;