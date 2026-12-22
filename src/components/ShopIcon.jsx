const paths = {
  back: 'M20 12H4m7-7-7 7 7 7',
  share: 'M12 16V3m-5 5 5-5 5 5M4 13v7h16v-7',
  bag: 'M4 8h16l1 13H3L4 8zm4 1V6a4 4 0 0 1 8 0v3',
  heart: 'M12 21 3 12C-2 5 6 0 12 7c6-7 14-2 9 5Z',
  check: 'M4 12l5 5L20 6'
};
export default function ShopIcon({name}) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}
