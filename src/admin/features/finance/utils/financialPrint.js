// Build a same-origin print view without injecting user-provided HTML.
// A real Print button works even when browsers suppress automatic print dialogs.
export function printTables(popup,{title,company,notes=[],tables}){
 if(!popup||popup.closed)throw Error("Print window was closed.");
 const d=popup.document;
 d.title=title;
 d.body.replaceChildren();
 const style=d.createElement("style");
 style.textContent="body{font:14px Arial,sans-serif;color:#172c24;margin:24px}h1{font-size:22px}h2{font-size:16px;margin-top:24px}p{white-space:pre-wrap}table{border-collapse:collapse;width:100%;margin-bottom:16px;font-size:12px}th,td{border:1px solid #ccd8d0;padding:8px;text-align:left;white-space:pre-wrap;overflow-wrap:anywhere}th{background:#eaf4ed}thead{display:table-header-group}tr{break-inside:avoid}button{padding:10px 18px;cursor:pointer} @media print{button{display:none}body{margin:0} @page{size:A4 landscape;margin:12mm}}";
 d.head.append(style);
 const add=(tag,value,parent=d.body)=>{const el=d.createElement(tag);el.textContent=String(value??"");parent.append(el);return el;};
 const button=add("button","Print / Save as PDF");button.type="button";button.addEventListener("click",()=>popup.print());
 add("h1",company);add("h2",title);for(const note of notes)add("p",note);
 for(const table of tables){
  if(table.title)add("h2",table.title);
  const t=add("table",""),head=add("thead","",t),hr=add("tr","",head);
  for(const cell of table.headers)add("th",cell,hr);
  const body=add("tbody","",t);
  for(const row of table.rows){const tr=add("tr","",body);for(const cell of row)add("td",cell,tr);}
 }
 popup.focus();
 // Some browsers block script-triggered print; the visible button is the fallback.
 try{popup.print();}catch{/* manual print remains available */}
}
