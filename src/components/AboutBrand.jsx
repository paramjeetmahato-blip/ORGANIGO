import { useBrand } from "../branding/brand";

export default function AboutBrand({title}) {
  const brand = useBrand();
  return (
        <div className="about-brand-card">
          <div className="about-brand-icon">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 4c-8 0-14 4-14 11a5 5 0 0 0 5 5c7 0 11-6 9-16Z" />
              <path d="M4 21c3-6 7-9 13-13" />
            </svg>
          </div>

          {title ? <h1>{title}</h1> : <h2>{brand.name}</h2>}

          <p>{brand.tagline}</p>
        </div>
  );
}
