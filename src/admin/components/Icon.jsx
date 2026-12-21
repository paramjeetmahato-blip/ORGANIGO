const paths = {
  support:"M4 4h16v13H9l-5 4zM8 9h8M8 13h5",
  search:"M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16M17 17l4 4",
  close:"M6 6l12 12M18 6L6 18",
  bell:"M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4",
  chevron:"M9 5l7 7-7 7",
  sales:"M3 3v18h18M7 16v-5M12 16V7M17 16V4",
  accounts:"M5 3h14v18H5zM8 7h8M8 11h8M8 15h3M14 15h2",
  packing:"M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7 4.5l10 5",
  "store-admins": "M12 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8M4 21v-3a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v3M8 21v-3M16 21v-3",
  riders: "M4 16a4 4 0 1 0 0 8 4 4 0 1 0 0-8M20 16a4 4 0 1 0 0 8 4 4 0 1 0 0-8M4 20l5-9h5l6 9M9 11l4 9H4M14 11l3-6h3M7 8h4",
  dashboard: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  orders:"M5 7h14l2 14H3zM9 10V6a3 3 0 0 1 6 0v4",
  payments:"M20 8H5a2 2 0 0 1 0-4h13v4M3 6v12a2 2 0 0 0 2 2h15V8M20 12h-5v4h5",
  inventory:"M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5",
  master:"M3 4h18v16H3zM3 9h18M9 9v11",
  "product-images":"M3 3h18v18H3zM7 8a2 2 0 1 0 4 0 2 2 0 1 0-4 0M3 17l5-5 4 4 4-5 5 6",
  branding:"M4 20h4L20 8l-4-4L4 16zM13 7l4 4",
  categories:"M3 3h8l10 10-8 8L3 11zM7 7h.3",
  delivery:"M2 17V5h12v12H8m6-9h4l4 5v4h-2m-6 0h2M4 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0m12 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  about:"M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 11v5M12 8v.1",
  store:"M4 11v10h16V11M4 3h16l2 6a3 3 0 0 1-5 2 3 3 0 0 1-5 0 3 3 0 0 1-5 0 3 3 0 0 1-5-2zM10 21v-6h4v6",
  plus:"M12 4v16M4 12h16",menu:"M3 6h18M3 12h18M3 18h18",
  external:"M6 18L18 6M7 6h11v11",arrow:"M3 12h18m-7-7 7 7-7 7",
  logout:"M10 3H4v18h6M9 12h12l-5-5m5 5-5 5",
  refresh:"M20 10A8 8 0 1 0 19 17M20 4v6h-6",clock:"M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 7v5l3 2",
  rupee:"M6 4h12M6 9h12M8 4a5 5 0 1 1 0 10H6l8 7",
  download:"M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"
};
export default function Icon({name}) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}
