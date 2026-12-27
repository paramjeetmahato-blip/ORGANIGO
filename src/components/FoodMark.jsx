export default function FoodMark({type}) {
  if (type !== "VEG" && type !== "NON_VEG") return null;
  const veg = type === "VEG";
  const label = veg ? "Vegetarian" : "Non-vegetarian";
  return (
    <svg role="img" aria-label={label} viewBox="0 0 20 20" width="18" height="18"
      style={{display:"inline-block",verticalAlign:"middle",marginRight:6,flexShrink:0,color:veg?"#087638":"#964021"}}>
      <title>{label}</title>
      <rect x="1" y="1" width="18" height="18" rx="2" stroke="currentColor" fill="white" strokeWidth="1.7"/>
      {veg ? <circle cx="10" cy="10" r="5" fill="currentColor"/> :
        <path d="M10 4 16 15H4Z" fill="currentColor"/>}
    </svg>
  );
}
