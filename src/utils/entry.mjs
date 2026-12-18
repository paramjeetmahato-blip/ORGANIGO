export function showLanding(location, desktop, authenticated) {
  return desktop && !authenticated && location.pathname === "/" &&
    !location.search && !location.hash && !location.state && location.key === "default";
}

export const modes = [
  {name:"Fresh",to:"/?category=Fruits+%26+Vegetables",description:"Fruit, vegetables, salads and juices"},
  {name:"Food",to:"/?service=School+Tiffin",description:"Tiffin and prepared meals"},
  {name:"Market",to:"/?shop=1",description:"Groceries and household essentials"}
];
