import React, { useEffect, useState } from "react";

const defaultSuggestions = [
  "Fresh Apples",
  "Farm Fresh Tomatoes",
  "Green Capsicum",
  "Fresh Mangoes",
  "Fresh Vegetables",
];

function HeaderSearch({
  searchQuery,
  onSearch,
  onClear,
  isListening,
  onVoiceSearch,
  products = [],
}) {
  const [activeIndex, setActiveIndex] = useState(0);

  const suggestions = [
    ...new Set(
      products
        .map((product) => product?.name?.trim())
        .filter(Boolean)
    ),
  ].slice(0, 12);

  const searchSuggestions =
    suggestions.length > 0 ? suggestions : defaultSuggestions;

  useEffect(() => {
    setActiveIndex(0);

    const timer = window.setInterval(() => {
      setActiveIndex((previous) => (
        previous + 1
      ) % searchSuggestions.length);
    }, 2400);

    return () => window.clearInterval(timer);
  }, [searchSuggestions.length]);

  return (
    <div className={`header-search ${searchQuery ? "has-query" : ""}`}>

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

        {!searchQuery && (
          <span className="header-search-placeholder" aria-hidden="true">
            <span className="header-search-placeholder-label">
              Search for
            </span>

            <span
              key={searchSuggestions[activeIndex] || "default"}
              className="header-search-placeholder-product"
            >
              {searchSuggestions[activeIndex]}
            </span>
          </span>
        )}

        <input
          id="organigo-search"
          name="search"
          type="search"
          placeholder=""
          value={searchQuery}
          onChange={onSearch}
          aria-label="Search ORGANIGO products"
          autoComplete="off"
        />

      </div>

      {searchQuery && (
        <button
          type="button"
          className="header-search-clear"
          onClick={onClear}
          aria-label="Clear search"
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
