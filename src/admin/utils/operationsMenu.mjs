// Group only the caller's already authorized tabs. Never manufacture permissions.
const sections=[
  ["Overview",["dashboard","about"]],
  ["Harvest & Mart",["inventory","add"]],
  ["ORGANIGO Canteen",["kitchen"]],
  ["Local partners",["vendors"]],
  ["Orders & fulfillment",["orders","packing"]],
  ["Delivery & dispatch",["dispatch","tracking","riders"]],
  ["Finance & reports",["payments","sales","accounts"]],
  ["Customer support",["support","push"]]
];
export function operationsGroups(menu){
  const byId=new Map(menu.map(item=>[item.id,item]));
  return sections.map(([title,ids])=>({title,items:ids.map(id=>byId.get(id)).filter(Boolean)}))
    .filter(group=>group.items.length);
}
