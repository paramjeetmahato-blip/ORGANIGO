import {useLocation} from "react-router-dom";
import {useBrand} from "../../branding/brand";
import { useEffect, useRef, useState } from "react";

function HeaderSearch({
  storefront,
  searchQuery,
  onSearch,
  onSubmitQuery,
  onClear,
  isListening,
  onVoiceSearch,
  products = [],
}) {
  const brand = useBrand();
  const input = useRef(null);
  const [focused, setFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const suggestions = [
    ...new Set(
      products
        .filter(item => item?.isActive !== false && Number(item?.stock) > 0)
        .map((product) => product?.name?.trim())
        .filter(Boolean)
    ),
  ].slice(0, 12);

  const searchSuggestions =
    suggestions.length > 0 ? suggestions : ["groceries"];

  useEffect(() => {
    if (focused || searchQuery || searchSuggestions.length < 2 ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const timer = window.setInterval(() => {
      setActiveIndex((previous) => (
        previous + 1
      ) % searchSuggestions.length);
    }, 2400);

    return () => window.clearInterval(timer);
  }, [searchSuggestions.length, focused, searchQuery]);

  const route=useLocation();
  const filterable=/^\/(fresh|mart|kitchen|food|market)\/?$/.test(route.pathname)&&!["stores","restaurants"].includes(new URLSearchParams(route.search).get("view"));
  const suggestion = searchSuggestions[activeIndex % searchSuggestions.length];

  return (
    <div className={`header-search ${searchQuery ? "has-query" : ""}`}>

      {filterable&&<button type="button" className="lm-filter-button" aria-label="Filters and sorting" onClick={()=>window.dispatchEvent(new Event("organigoFilters"))}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M2 6h20M2 12h20M2 18h20"/><path fill="white" d="M6 4h3v4H6zM15 10h3v4h-3zM8 16h3v4H8z"/></svg></button>}
      <svg
        className="header-search-icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4-4" />
      </svg>

      <div className="header-search-input-wrap">

        {!searchQuery && !focused && (
          <span className="header-search-placeholder" aria-hidden="true">
            <span className="header-search-placeholder-label">
              Search for
            </span>

            <span
              key={suggestion}
              className="header-search-placeholder-product"
            >
              {suggestion}
            </span>
          </span>
        )}

        <input
          id="organigo-search"
          name="search"
          type="text"
          inputMode="search"
          ref={input}
          placeholder={focused ? "Search products" : ""}
          enterKeyHint="search"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={event => {
            if (event.key === "Escape" && searchQuery) {
              event.preventDefault();
              onClear();
            }
            if (storefront && event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (onSubmitQuery) return onSubmitQuery(searchQuery);
              input.current.blur();
              document.getElementById("shop-products")?.scrollIntoView({ block: "start" });
            }
          }}
          value={searchQuery}
          onChange={onSearch}
          aria-label={"Search "+brand.name+" products"}
          autoComplete="off"
        />

      </div>

      {searchQuery && (
        <button
          type="button"
          className="header-search-clear"
          onClick={() => { onClear(); input.current?.focus(); }}
          aria-label="Clear search"
          title="Clear search"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2" strokeLinecap="round">
            <path d="m18 6-12 12M6 6l12 12" />
          </svg>
        </button>
      )}

      <button
        type="button"
        className={`header-search-mic ${isListening ? "listening" : ""}`}
        onClick={onVoiceSearch}
        disabled={isListening}
        aria-label="Search using voice"
        title="Voice Search"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="9" y="2" width="6" height="12" rx="3" />
          <path d="M5 10v2a7 7 0 0 0 14 0v-2" />
          <path d="M12 19v3M8 22h8" />
        </svg>
      </button>

    </div>
  );
}

export default HeaderSearch;
