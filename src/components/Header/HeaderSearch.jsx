import React from "react";

function HeaderSearch({
  searchQuery,
  onSearch,
  onClear,
  isListening,
  onVoiceSearch,
}) {
  return (
    <div className="header-search">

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

      <input
        id="organigo-search"
        name="search"
        type="search"
        placeholder="Search fruits, vegetables, juice..."
        value={searchQuery}
        onChange={onSearch}
        aria-label="Search ORGANIGO products"
      />

      {searchQuery && (
        <button
          type="button"
          className="header-search-clear"
          onClick={onClear}
          aria-label="Clear search"
        >
          ✕
        </button>
      )}

      <button
        type="button"
        className={`header-search-mic ${
          isListening ? "listening" : ""
        }`}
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