const paths = {
  sprout:'M3 21 16 8M6 18C0 5 14 6 21 3 21 15 16 21 6 18Z',
  chef:'M6 14a5 5 0 1 1 1-10 6 6 0 0 1 10 0 5 5 0 1 1 1 10v7H6zM6 17h12',
  basket:'M2 9h20l-3 12H5zM6 9l4-6m8 6-4-6M10 13v4m4-4v4',
  northeast:'M5 19 19 5M6 5h13v13',
  forward:'M3 12h18m-6-6 6 6-6 6',
  back: 'M20 12H4m7-7-7 7 7 7',
  share: 'M12 16V3m-5 5 5-5 5 5M4 13v7h16v-7',
  bag: 'M4 8h16l1 13H3L4 8zm4 1V6a4 4 0 0 1 8 0v3',
  heart: 'M12 21 3 12C-2 5 6 0 12 7c6-7 14-2 9 5Z',
  check: 'M4 12l5 5L20 6',
  explore: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm4 6-2.5 5.5L8 16l2.5-5.5L16 8Z',
  company: 'M3 21h18M5 21V5l7-3 7 3v16M9 8h.1M15 8h.1M9 12h.1M15 12h.1M10 21v-5h4v5',
  support: 'M3 13v-1a9 9 0 0 1 18 0v1M3 13h3v6H3zM18 13h3v6h-3zM18 19a3 3 0 0 1-3 3h-3',
  legal: 'M12 2l8 4v6c0 4.5-3.5 8-8 10-4.5-2-8-5.5-8-10V6zM8 12l3 3 5-6',
  categories: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  location: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  up: 'M12 19V5m-6 6 6-6 6 6',
  chevronDown: 'm6 9 6 6 6-6'
};
export default function ShopIcon({name}) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}
