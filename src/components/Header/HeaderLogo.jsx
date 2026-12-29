import {useBrand} from "../../branding/brand";
import { Link } from "react-router-dom";

function HeaderLogo() {
  const brand = useBrand();
  return (
    <Link to="/shop" className="organigo-header-logo">
      <img
        src={brand.logo}
        loading="lazy"
        alt={brand.name}
        className="organigo-header-logo-image"
      />
    </Link>
  );
}

export default HeaderLogo;