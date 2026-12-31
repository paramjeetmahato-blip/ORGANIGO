const titles = {
  ledger: "Ledger Book",
  cash: "Cash Book",
  bank: "Bank Book",
  day: "Day Book"
};

function amount(value) {
  if (value === null || value === undefined) return "";

  const n = BigInt(value);
  const abs = n < 0n ? -n : n;

  return (n < 0n ? "-" : "") +
    String(abs / 100n) + "." +
    String(abs % 100n).padStart(2, "0");
}

function balance(value) {
  if (value === null || value === undefined) return "";

  const n = BigInt(value);

  return amount(n < 0n ? -n : n) +
    (n < 0n ? " Cr" : n > 0n ? " Dr" : "");
}

function verify(report) {
  if (!report?.complete || report.hasMore ||
      !Array.isArray(report.rows) ||
      report.rowCount !== report.rows.length ||
      !titles[report.kind]) {
    throw Error("Incomplete financial report.");
  }

  let debit = 0n;
  let credit = 0n;
  let running = BigInt(
    report.summary.openingBalancePaise ?? 0
  );

  const ids = new Set();

  for (const row of report.rows) {
    if (!row.id || ids.has(row.id)) {
      throw Error("Duplicate or invalid journal.");
    }

    ids.add(row.id);

    debit += BigInt(row.debitPaise);
    credit += BigInt(row.creditPaise);

    running += BigInt(row.debitPaise) -
      BigInt(row.creditPaise);

    if (report.kind !== "day" &&
        running !== BigInt(row.runningBalancePaise)) {
      throw Error("Running balance mismatch.");
    }
  }

  if (debit !== BigInt(report.summary.debitPaise) ||
      credit !== BigInt(report.summary.creditPaise)) {
    throw Error("Report totals mismatch.");
  }

  if (report.kind === "day" && debit !== credit) {
    throw Error("Day Book is not balanced.");
  }

  if (report.kind !== "day" &&
      running !== BigInt(report.summary.closingBalancePaise)) {
    throw Error("Closing balance mismatch.");
  }
}

function dateIST(value) {
  return new Date(value).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata"
  });
}

function filename(report) {
  return report.kind + "-book-" +
    report.period.from + "-to-" + report.period.to;
}

function company(report) {
  if (!report.companyName) {
    throw Error("Company name unavailable.");
  }

  return report.companyName;
}

function summaryRows(report) {
  const s = report.summary;

  return [
    ["Opening balance", balance(s.openingBalancePaise)],
    ["Total debit", amount(s.debitPaise)],
    ["Total credit", amount(s.creditPaise)],
    ["Closing balance", balance(s.closingBalancePaise)]
  ].filter(row => row[1] !== "");
}

function csvText(value) {
  let text = String(value ?? "");

  if (/^[\s\uFEFF]*[=+@-]/.test(text) ||
      /^[\t\r\n]/.test(text)) {
    text = "'" + text;
  }

  return '"' + text.replaceAll('"', '""') + '"';
}

export function createFinancialCSV(report) {
  verify(report);

  const rows = [
    [company(report)],
    [titles[report.kind]],
    ["Period", report.period.from, report.period.to],
    ["Timezone", "Asia/Kolkata"],
    ["Generated", dateIST(report.exportedAt)],
    ["Coverage", "Posted journals only"],
    ["Account", report.account?.code || "",
      report.account?.name || ""],
    [],
    ...summaryRows(report),
    [],
    ["Date IST", "Voucher", "Reference", "Source",
      "Description", "Bank UTR", "Reversal of",
      "Debit INR", "Credit INR", "Running balance"]
  ];

  for (const row of report.rows) {
    rows.push([
      dateIST(row.postingDate),
      row.voucherNumber || "",
      row.reference,
      row.source,
      row.description,
      row.externalReference || "",
      row.reversalOf || "",
      amount(row.debitPaise),
      amount(row.creditPaise),
      balance(row.runningBalancePaise)
    ]);
  }

  rows.push([], ["Journal count", report.rowCount]);

  return "\uFEFF" +
    rows.map(row => row.map(csvText).join(","))
      .join("\r\n");
}

export function downloadFinancialCSV(report) {
  const csv = createFinancialCSV(report);

  const blob = new Blob([csv], {
    type: "text/csv;charset=utf-8"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename(report) + ".csv";

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function createFinancialPDF(report) {
  verify(report);

  const { jsPDF } = await import("jspdf");
  const { autoTable } = await import("jspdf-autotable");

  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4"
  });

  doc.setTextColor(18, 103, 66);
  doc.setFontSize(17);

  const companyLines = doc.splitTextToSize(
    company(report), 267
  );

  doc.text(companyLines, 15, 17);

  const top = 17 + companyLines.length * 7;

  doc.setTextColor(30, 45, 40);
  doc.setFontSize(13);
  doc.text(titles[report.kind], 15, top);

  doc.setFontSize(9);
  doc.text(
    "Period: " + report.period.from +
    " to " + report.period.to + " (IST)",
    15, top + 7
  );

  doc.text(
    "Posted journals only | Currency: INR",
    15, top + 13
  );

  doc.text(
    "Generated: " + dateIST(report.exportedAt),
    15, top + 19
  );

  doc.text(
    "Account: " + (report.account
      ? report.account.code + " - " + report.account.name
      : "All accounts"),
    15, top + 25
  );

  autoTable(doc, {
    startY: top + 30,
    head: [["Particulars", "Amount (INR)"]],
    body: summaryRows(report),
    theme: "grid",
    headStyles: { fillColor: [18, 103, 66] },
    styles: { fontSize: 9, cellPadding: 2.5 },
    margin: { left: 15, right: 15 }
  });

  const day = report.kind === "day";

  const headers = [
    "Date IST", "Voucher / Reference", "Particulars",
    "Debit INR", "Credit INR"
  ];

  if (!day) headers.push("Balance");

  const body = report.rows.map(row => [
    dateIST(row.postingDate),
    [
      row.voucherNumber,
      row.reference
    ].filter(Boolean).join(String.fromCharCode(10)),
    [
      row.description,
      row.externalReference
        ? "UTR: " + row.externalReference : "",
      row.reversalOf
        ? "Reversal of: " + row.reversalOf : ""
    ].filter(Boolean).join(String.fromCharCode(10)),
    amount(row.debitPaise),
    amount(row.creditPaise),
    ...(!day ? [balance(row.runningBalancePaise)] : [])
  ]);

  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 8,
    head: [headers],
    body,
    theme: "grid",
    showHead: "everyPage",
    headStyles: { fillColor: [18, 103, 66] },
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      overflow: "linebreak"
    },
    columnStyles: {
      3: { halign: "right" },
      4: { halign: "right" },
      5: { halign: "right" }
    },
    margin: {
      top: 15, bottom: 18,
      left: 15, right: 15
    }
  });

  const pages = doc.getNumberOfPages();

  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFontSize(8);
    doc.setTextColor(90, 100, 95);

    doc.text(
      "Posted journals: " + report.rowCount +
      " | Accounting report",
      15, 200
    );

    doc.text(
      "Page " + page + " of " + pages,
      282, 200, { align: "right" }
    );
  }

  return { doc, filename: filename(report) + ".pdf" };
}
export async function printFinancialReport(report,popup) {
  verify(report);
  const {printTables}=await import("./financialPrint.js");
  const day=report.kind==="day";
  printTables(popup,{
    title:titles[report.kind],company:company(report),
    notes:["Period: "+report.period.from+" to "+report.period.to+" (IST)","Posted journals only · INR",report.account?report.account.code+" · "+report.account.name:"All accounts"],
    tables:[
      {headers:["Particulars","Amount (INR)"],rows:summaryRows(report)},
      {headers:["Date IST","Voucher / Reference","Particulars","Debit INR","Credit INR",...(!day?["Balance"]:[])],
      rows:report.rows.map(row=>[dateIST(row.postingDate),[row.voucherNumber,row.reference].filter(Boolean).join("\n"),[row.description,row.externalReference?"UTR: "+row.externalReference:"",row.reversalOf?"Reversal of: "+row.reversalOf:""].filter(Boolean).join("\n"),amount(row.debitPaise),amount(row.creditPaise),...(!day?[balance(row.runningBalancePaise)]:[])])}
    ]
  });
}
