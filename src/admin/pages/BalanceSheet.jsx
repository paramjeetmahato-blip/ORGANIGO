import { useState } from "react";

export default function BalanceSheet({ books, balance, money }) {
  const [hideZero, setHideZero] = useState(true);

  const s = balance.summary;

  const assets = BigInt(s.assetsPaise);
  const liabilities = BigInt(s.liabilitiesPaise);
  const postedEquity = BigInt(s.equityPaise);
  const profit = BigInt(s.revenuePaise) -
    BigInt(s.expensesPaise);

  const equity = postedEquity + profit;
  const total = liabilities + equity;
  const difference = assets - total;

  function group(type) {
    return balance.rows
      .filter(row => row.type === type)
      .map(row => {
        const net = BigInt(row.closingDebitPaise) -
          BigInt(row.closingCreditPaise);

        return {
          ...row,
          amount: type === "ASSET" ? net : -net
        };
      })
      .filter(row => !hideZero || row.amount !== 0n);
  }

  function section(title, type, subtotal) {
    return (
      <section className="st-panel">
        <h3>{title}</h3>
        <div className="st-scroll">
          <table>
            <thead>
              <tr>
                <th>Account</th>
                <th>Amount (INR)</th>
              </tr>
            </thead>
            <tbody>
              {group(type).map(row => (
                <tr key={row.accountId}>
                  <td>{row.code} · {row.name}</td>
                  <td>{money(row.amount)}</td>
                </tr>
              ))}
              {type === "EQUITY" && (
                <tr>
                  <td>Cumulative posted profit / loss</td>
                  <td>{money(profit)}</td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr>
                <th>Total {title}</th>
                <th>{money(subtotal)}</th>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    );
  }

  return (
    <div className="st-stack">
      <section className="st-panel">
        <small>FINANCIAL STATEMENTS</small>
        <h2>Balance Sheet</h2>
        <h3>{books.name}</h3>
        <p>All posted accounting periods · INR</p>

        <label className="fc-zero-toggle">
          <input
            type="checkbox"
            checked={hideZero}
            onChange={e => setHideZero(e.target.checked)}
          />
          Hide zero balances
        </label>
      </section>

      {section("Assets", "ASSET", assets)}
      {section("Liabilities", "LIABILITY", liabilities)}
      {section("Equity", "EQUITY", equity)}

      <section className="st-panel">
        <h3>Balance Sheet Summary</h3>
        <div className="st-scroll">
          <table>
            <tbody>
              <tr>
                <td>Total assets</td>
                <td>{money(assets)}</td>
              </tr>
              <tr>
                <td>Total liabilities</td>
                <td>{money(liabilities)}</td>
              </tr>
              <tr>
                <td>Total equity</td>
                <td>{money(equity)}</td>
              </tr>
              <tr>
                <th>Liabilities + Equity</th>
                <th>{money(total)}</th>
              </tr>
              <tr>
                <th>Difference</th>
                <th>{money(difference)}</th>
              </tr>
            </tbody>
          </table>
        </div>

        <p className={
          difference === 0n && balance.balanced
            ? "fc-balanced"
            : "fc-error"
        }>
          {difference === 0n && balance.balanced
            ? "Balance Sheet balanced."
            : "Accounting discrepancy detected."}
        </p>
      </section>
    </div>
  );
}
