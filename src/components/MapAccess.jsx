import {mapUrl} from "../utils/mapUrl.mjs";
import "../styles/common/MapAccess.css";

export default function MapAccess({point,directions=false,children,className=""}){
  const url=mapUrl(point,directions);
  if(!url)return null;
  return <div className="map-access">
    <a className={className} href={url} target="_blank" rel="noopener noreferrer">
      {children || "Open in Ola Maps"}
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 4h6v6m0-6L9 15M10 5H4v15h15v-6"/></svg>
    </a>
  </div>;
}
