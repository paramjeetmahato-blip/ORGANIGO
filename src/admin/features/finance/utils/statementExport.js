const labels={
 balanceSheet:[["Assets","assetsPaise"],["Liabilities","liabilitiesPaise"],["Posted equity (includes retained earnings)","postedEquityPaise"],["Prior unclosed earnings","priorUnclosedEarningsPaise"],["Current financial year profit / loss","currentFYProfitPaise"],["Total equity","totalEquityPaise"],["Liabilities and equity","liabilitiesAndEquityPaise"]],
 profitLoss:[["Revenue","revenuePaise"],["Recorded cost of goods sold","costOfGoodsSoldPaise"],["Revenue less recorded COGS","grossProfitPaise"],["Other recorded expenses","otherExpensesPaise"],["Net profit / loss","netProfitPaise"]],
 cashFlow:[["Opening cash and bank","openingPaise"],["Operating","operatingPaise"],["Investing (recognized only)","investingPaise"],["Financing","financingPaise"],["Opening balance adjustments","openingAdjustmentsPaise"],["Unclassified","unclassifiedPaise"],["Net movement","netMovementPaise"],["Closing cash and bank","closingPaise"]]
};
export const titles={balanceSheet:"Balance Sheet",profitLoss:"Profit & Loss",cashFlow:"Cash Flow Statement"};
export function sections(report,kind){
 const result=[{title:titles[kind],rows:labels[kind].map(([name,key])=>[name,report[kind][key]])}];
 for(const type of kind==="balanceSheet"?["ASSET","LIABILITY","EQUITY"]:kind==="profitLoss"?["REVENUE","EXPENSE"]:[]){
  result.push({title:type,rows:report.groups[type].filter(a=>BigInt(a.amountPaise)!==0n).map(a=>[a.code+" · "+a.name,a.amountPaise])});
 }
 if(kind==="cashFlow"&&report.cashFlow.unclassifiedCount) result.push({title:"Unclassified journals (first 100)",rows:report.cashFlow.unclassifiedRows.map(r=>[r.reference,r.amountPaise])});
 return result;
}
export function decimal(value){
 const n=BigInt(value),a=n<0n?-n:n;
 return (n<0n?"-":"")+String(a/100n)+"."+String(a%100n).padStart(2,"0");
}
function quote(value){return '"'+String(value).replaceAll('"','""')+'"';}
export function safeText(value){
 const s=String(value??"");
 return quote(/^[\s\uFEFF\u0000-\u001f]*[=+@-]/u.test(s)||/^[\t\r\n]/.test(s)?"'"+s:s);
}
export function csv(report,kind){
 const rows=[[safeText(report.companyName)],[safeText(titles[kind])],[safeText("Period"),safeText(report.period.from),safeText(report.period.to)],[safeText("Posted journals only; not audited")]];
 for(const section of sections(report,kind)){
  rows.push([safeText(section.title),safeText("INR")]);
  for(const [name,value] of section.rows) rows.push([safeText(name),decimal(value)]);
 }
 return "\uFEFF"+rows.map(r=>r.join(",")).join("\r\n");
}
export async function pdf(report,kind){
 const {jsPDF}=await import("jspdf"),{autoTable}=await import("jspdf-autotable");
 const doc=new jsPDF();
 doc.setFontSize(15);const name=doc.splitTextToSize(report.companyName,180);doc.text(name,15,16);
 let y=20+name.length*7;
 doc.setFontSize(12);doc.text(titles[kind],15,y);y+=7;
 doc.setFontSize(9);doc.text(report.period.from+" to "+report.period.to+" (IST)",15,y);
 doc.text("Posted journals only | INR | Not audited",15,y+6);
 y+=12;
 for(const section of sections(report,kind)){
  autoTable(doc,{startY:y,head:[[section.title,"Amount (INR)"]],body:section.rows.map(([n,v])=>[n,decimal(v)]),theme:"grid",headStyles:{fillColor:[18,103,66]},columnStyles:{1:{halign:"right"}},margin:{top:15,bottom:18}});
  y=doc.lastAutoTable.finalY+6;
 }
 return doc;
}
export function downloadCSV(report,kind,name){
 const url=URL.createObjectURL(new Blob([csv(report,kind)],{type:"text/csv;charset=utf-8"}));
 const a=document.createElement("a");a.href=url;a.download=name+".csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
