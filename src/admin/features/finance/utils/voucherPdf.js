import { amountInWords } from "./amountInWords.js";

const voucherTypes = {
  REC: "Receipt Voucher",
  PAY: "Payment Voucher",
  CON: "Contra Voucher",
  JRN: "Journal Voucher",
  REV: "Reversal Voucher"
};

function currency(paise) {
  const n = BigInt(paise);

  if (n < 0n) throw Error("Invalid voucher amount.");

  return "INR " +
    (n / 100n).toLocaleString("en-IN") +
    "." + String(n % 100n).padStart(2, "0");
}

export async function createVoucherPdf({
  entry, books, accounts
}) {
  if (!entry?.reference || !books?.name ||
      !Array.isArray(entry.lines) ||
      !entry.lines.length ||
      !Array.isArray(accounts)) {
    throw Error("Incomplete voucher data.");
  }

  const debit = entry.lines.reduce(
    (sum, line) => sum + BigInt(line.debitPaise),
    0n
  );

  const credit = entry.lines.reduce(
    (sum, line) => sum + BigInt(line.creditPaise),
    0n
  );

  if (debit !== credit || debit <= 0n) {
    throw Error("Invalid or unbalanced voucher.");
  }

  const [{ jsPDF }, { autoTable }] =
    await Promise.all([
      import("jspdf"),
      import("jspdf-autotable")
    ]);

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4"
  });

  const number = entry.voucherNumber ||
    entry.reference;

  const title = voucherTypes[entry.voucherType] ||
    "Legacy Accounting Voucher";

  const date = new Date(entry.postingDate);

  if (!Number.isFinite(date.getTime())) {
    throw Error("Invalid voucher date.");
  }

  doc.setProperties({
    title: title + " - " + number,
    author: books.name,
    subject: "Accounting voucher"
  });

  doc.setTextColor(22, 130, 59);
  doc.setFontSize(19);
  doc.setFont("helvetica", "bold");

  doc.text(
    doc.splitTextToSize(books.name, 178),
    105, 19, { align: "center" }
  );

  autoTable(doc, {
    startY: 35,
    theme: "plain",
    margin: { left: 16, right: 16 },
    styles: {
      fontSize: 10,
      overflow: "linebreak"
    },
    body: [
      ["Document", title],
      ["Voucher number", number],
      ["Financial year", entry.financialYear || "Legacy"],
      ["Posting date", date.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata"
      }) + " IST"],
      ["Status", entry.reversedBy
        ? "Reversed" : "Posted"],
      ["Transaction reference", entry.reference],
      ["Bank UTR / External reference",
        entry.externalReference || "Not provided"],
      ["Original journal", entry.reversalOf || "-"],
      ["Reversed by", entry.reversedBy || "-"]
    ]
  });

  const rows = entry.lines.map(line => {
    const account = accounts.find(
      a => String(a._id) === String(line.accountId)
    );

    return [
      account
        ? account.code + " - " + account.name
        : String(line.accountId),
      currency(line.debitPaise),
      currency(line.creditPaise)
    ];
  });

  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 7,
    margin: { left: 16, right: 16 },
    head: [["Ledger", "Debit", "Credit"]],
    body: rows,
    foot: [["Total", currency(debit), currency(credit)]],
    theme: "grid",
    headStyles: {
      fillColor: [22, 130, 59]
    },
    footStyles: {
      fillColor: [235, 245, 238],
      textColor: [20, 40, 30]
    },
    columnStyles: {
      1: { halign: "right" },
      2: { halign: "right" }
    },
    styles: {
      fontSize: 10,
      overflow: "linebreak"
    }
  });

  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 7,
    margin: { left: 16, right: 16 },
    theme: "plain",
    body: [
      ["Amount in words", amountInWords(debit)],
      ["Narration", entry.description || "-"]
    ],
    styles: {
      fontSize: 10,
      overflow: "linebreak"
    }
  });

  let y = doc.lastAutoTable.finalY + 25;

  if (y > 255) {
    doc.addPage();
    y = 35;
  }

  doc.setDrawColor(150);
  doc.line(16, y, 80, y);
  doc.line(130, y, 194, y);

  doc.setFontSize(10);
  doc.setTextColor(70);

  doc.text("Prepared by", 16, y + 5);
  doc.text("Authorised signatory", 130, y + 5);

  const pages = doc.getNumberOfPages();

  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(100);

    doc.text(
      "System-generated accounting voucher | Page " +
      i + " of " + pages,
      105, 286, { align: "center" }
    );
  }

  return {
    doc,
    filename: number.replace(/[^A-Za-z0-9_-]/g, "-")
      + ".pdf"
  };
}
