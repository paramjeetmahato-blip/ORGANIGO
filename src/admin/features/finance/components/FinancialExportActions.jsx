import { useRef, useState, useEffect } from "react";

export default function FinancialExportActions({
  kind, account, period, request, companyId
}) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const active = useRef(null);

  useEffect(() => {
    return () => active.current?.abort();
  }, []);

  async function run(action) {
    if (active.current) return;

    const controller = new AbortController();
    active.current = controller;

    let printWindow = null;

    setBusy(action);
    setError("");

    try {
      if (action === "print") {
        printWindow = window.open("", "_blank");

        if (!printWindow) {
          throw Error("Allow popups to print the report.");
        }

        printWindow.opener = null;
        printWindow.document.body.textContent =
          "Preparing financial report...";
      }

      const params = new URLSearchParams({
        from: period.from,
        to: period.to
      });

      if (kind === "ledger") {
        params.set("account", account);
      }

      const report = await request(
        "/books/" + kind + "/export?" + params,
        "GET",
        AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(60000)
        ])
      );

      if (controller.signal.aborted) return;

      if (
        !report.complete ||
        report.companyId !== String(companyId) ||
        report.kind !== kind ||
        report.period?.from !== period.from ||
        report.period?.to !== period.to ||
        (kind === "ledger" &&
          report.account?.code !== account)
      ) {
        throw Error("Report identity mismatch. Refresh and retry.");
      }

      const exporter = await import(
        "../utils/financialReportExport.js"
      );

      if (controller.signal.aborted) return;

      if (action === "csv") {
        exporter.downloadFinancialCSV(report);
      } else if (action === "print") {
        await exporter.printFinancialReport(report, printWindow);
      } else {
        const { doc, filename } = await exporter.createFinancialPDF(report);
        if (controller.signal.aborted) return;
        doc.save(filename);
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err.message || "Unable to export report.");
      }

      if (printWindow && !printWindow.closed) {
        printWindow.close();
      }

    } finally {
      if (controller.signal.aborted &&
          printWindow && !printWindow.closed) {
        printWindow.close();
      }

      active.current = null;

      if (!controller.signal.aborted) setBusy("");
    }
  }

  return (
    <div className="fbooks-export">
      <div className="fbooks-export-buttons">
        <button type="button" disabled={!!busy}
          onClick={() => run("pdf")}>
          {busy === "pdf" ? "Preparing PDF..." : "Download PDF"}
        </button>

        <button type="button" disabled={!!busy}
          onClick={() => run("csv")}>
          {busy === "csv" ? "Preparing CSV..." : "Export CSV"}
        </button>

        <button type="button" disabled={!!busy}
          onClick={() => run("print")}>
          {busy === "print" ? "Preparing print..." : "Print Report"}
        </button>
      </div>

      <small>
        Entire selected period · Maximum 5,000 vouchers
      </small>

      {error && <p role="alert">{error}</p>}
    </div>
  );
}
