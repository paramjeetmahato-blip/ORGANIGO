import {useBrand} from "../branding/brand";
import { NavLink, useLocation } from "react-router-dom";

const sections = [
  ["", "Overview"], ["/fresh", "Harvest"], ["/kitchen", "Feast"], ["/mart", "Mart"], ["/delivery", "Delivery"], ["/refund", "Refunds"],
  ["/terms", "Terms"], ["/privacy", "Privacy"], ["/partner", "Partner with us"],
  ["/careers", "Careers"], ["/licenses", "Licenses"], ["/contact", "Contact"],
];

export default function AboutNav() {
  const brand = useBrand();
  const base = useLocation().pathname.startsWith("/account/") ? "/account" : "";
  return (
    <nav className="about-links" aria-label={"About " + brand.name}>
      <NavLink to="/shop">Shop</NavLink>
      {sections.map(([path, label]) => (
        <NavLink end key={label} to={base + "/about" + path}>{label}</NavLink>
      ))}
      <NavLink to={base + "/support"}>Help &amp; Support</NavLink>
    </nav>
  );
}
