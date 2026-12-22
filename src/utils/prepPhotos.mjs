const photos = {
  Papaya: {Peeled:0, Diced:1, Sliced:2},
  Pineapple: {Peeled:3, Diced:4, Sliced:5},
  Potato: {Peeled:6, Diced:7, Sliced:8, Chopped:9},
  Carrot: {Peeled:10, Sliced:11, Chopped:12, Grated:13},
  "Red Onion": {Peeled:14, Sliced:15, Chopped:16, Diced:17},
  "Bottle Gourd": {Peeled:18, Diced:19, Chopped:20, Grated:21},
  Okra: {Sliced:22, Chopped:23},
  Spinach: {Chopped:24},
  Apple: {Peeled:25, Sliced:26, Diced:27}
};

export function prepPhoto(listing, pack) {
  const cut = pack?.unit?.split("/")[0].trim();
  const id = photos[listing.name]?.[cut];
  return (listing !== pack && pack?.image) || (Number.isInteger(id) ? "/prep/" + id + ".jpg" : listing.image);
}

export function photoChoices(listing) {
  const choices = [];
  for (const pack of listing?.packs || []) {
    const image = prepPhoto(listing, pack);
    if (image && !choices.some(option => option.image === image)) choices.push({...pack, image});
  }
  return choices;
}
