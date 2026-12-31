import { useState, useRef } from "react";

export default function VoucherExportActions({
  entry, books, accounts
}) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const lock = useRef(false);

  async function exportVoucher(action) {
    if (lock.current) return;

    lock.current = true;
    setBusy(action);
    setError("");

    let printWindow = null;
    let url = null;

    try {
      if (action === "print") {
        printWindow = window.open("", "_blank");

        if (!printWindow) {
          throw Error("Allow pop-ups to open the printable voucher.");
        }

        printWindow.opener = null;
        printWindow.document.title = "Preparing voucher";
        printWindow.document.body.textContent =
          "Preparing printable voucher...";
      }

      const { createVoucherPdf } =
        await import("../utils/voucherPdf.js");

      const { doc, filename } =
        await createVoucherPdf({
          entry, books, accounts
        });

      if (action === "download") {
        doc.save(filename);
      } else {
        if (printWindow.closed) {
          throw Error("Print window was closed.");
        }

        doc.autoPrint();

        url = URL.createObjectURL(
          doc.output("blob")
        );

        printWindow.location.replace(url);

        const timer = window.setInterval(() => {
          if (printWindow.closed) {
            URL.revokeObjectURL(url);
            window.clearInterval(timer);
          }
        }, 1000);
      }
    } catch (err) {
      if (printWindow && !printWindow.closed) {
        printWindow.close();
      }

      if (url) URL.revokeObjectURL(url);

      setError(
        err.message || "Unable to export voucher."
      );
    } finally {
      lock.current = false;
      setBusy("");
    }
  }

  return (
    <div className="vr-export">
      <div className="vr-export-actions">
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => exportVoucher("print")}
        >
          {busy === "print"
            ? "Preparing..."
            : "Print voucher"}
        </button>

        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => exportVoucher("download")}
        >
          {busy === "download"
            ? "Generating PDF..."
            : "Download PDF"}
        </button>
      </div>

      {error && <p role="alert">{error}</p>}
    </div>
  );
}
