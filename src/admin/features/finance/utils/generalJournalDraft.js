export const MAX_JOURNAL_LINES=20;
export function journalPaise(value){
 if(typeof value!=="string"||!/^\d{1,11}(\.\d{1,2})?$/.test(value))return null;
 const [whole,frac=""]=value.split(".");const n=BigInt(whole)*100n+BigInt(frac.padEnd(2,"0"));
 return n>0n?n:null;
}
export function journalTotals(lines,allowed){
 let debit=0n,credit=0n;const seen=new Set();let valid=Array.isArray(lines)&&lines.length>=2&&lines.length<=MAX_JOURNAL_LINES;
 for(const l of (Array.isArray(lines)?lines:[])){const amount=journalPaise(l.amount);if(!amount||!allowed.has(l.code)||seen.has(l.code)||!["DEBIT","CREDIT"].includes(l.side))valid=false;
  seen.add(l.code);if(l.side==="DEBIT")debit+=amount||0n;else if(l.side==="CREDIT")credit+=amount||0n;
 }
 return {debit,credit,difference:debit-credit,balanced:valid&&debit>0n&&debit===credit&&debit<=BigInt(Number.MAX_SAFE_INTEGER)};
}
