import {useState} from "react";
import {createPortal} from "react-dom";
import {LandingView} from "../../../../pages/Landing";
import css from "../../../../styles/customer/Landing.css?raw";

// Render the actual component in a separate viewport so media queries are genuine.
// Draft stays in memory and is never exposed through a public API.
export default function LandingPreview({draft,mobile}){
  const [root,setRoot]=useState(null);
  const width=mobile?390:1280;
  return <div className="wc-landing-frame-wrap">
    <small>{width}px viewport · draft only · navigation disabled in preview. Footer managed separately.</small>
    <iframe title="Corporate landing draft preview" width={width} height={720}
      srcDoc={'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0"><div id="preview-root"></div></body></html>'}
      onLoad={event=>{
        const doc=event.currentTarget.contentDocument;
        if(!doc)return;
        const style=doc.createElement("style");style.textContent=css;doc.head.append(style);
        setRoot(doc.getElementById("preview-root"));
      }}/>
    {root&&createPortal(<div onClickCapture={e=>{if(e.target.closest("a")){e.preventDefault();e.stopPropagation();}}}><LandingView preview content={{...draft,publishedAt:"preview"}}/></div>,root)}
  </div>;
}
