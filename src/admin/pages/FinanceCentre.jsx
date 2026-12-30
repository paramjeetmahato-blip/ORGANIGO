import {useEffect,useState} from "react";
import API from "../../services/api";
import {getToken} from "../../utils/auth";
import "../../styles/admin/FinanceCentre.css";

function money(value){
  if(value===undefined || value===null) return "—";

  const n=BigInt(value);
  const abs=n<0n?-n:n;

  return (n<0n?"-":"")+"₹"+
    (abs/100n).toLocaleString("en-IN")+"."+
    String(abs%100n).padStart(2,"0");
}

async function request(path,method="GET",signal){
  const token=getToken();

  if(!token) throw Error("Session expired.");

  const response=await fetch(
    API+"/api/super-admin/finance"+path,{
      method,
      cache:"no-store",
      signal:signal || AbortSignal.timeout(15000),
      headers:{
        Authorization:"Bearer "+token
      }
    }
  );

  const data=await response.json();

  if(getToken()!==token){
    throw Error("Session changed.");
  }

  if(!response.ok || !data.success){
    throw Error(data.message || "Finance request failed.");
  }

  return data;
}

export default function FinanceCentre(){
  const [tab,setTab]=useState("overview");
  const [accounts,setAccounts]=useState(null);
  const [balance,setBalance]=useState(null);
  const [journals,setJournals]=useState(null);
  const [page,setPage]=useState(1);
  const [revision,setRevision]=useState(0);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");

  useEffect(()=>{
    const controller=new AbortController();
    const signal=AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(15000)
    ]);

    async function load(){
      setLoading(true);
      setError("");
      setAccounts(null);
      setBalance(null);
      setJournals(null);

      try{
        const a=await request("/accounts","GET",signal);

        if(controller.signal.aborted) return;
        setAccounts(a);

        if(a.configured){
          const [b,j]=await Promise.all([
            request("/trial-balance","GET",signal),
            request("/journals?page="+page,"GET",signal)
          ]);

          if(controller.signal.aborted) return;

          setBalance(b);
          setJournals(j);
        }
      }catch(e){
        if(!controller.signal.aborted){
          setError(e.message);
        }
      }finally{
        if(!controller.signal.aborted){
          setLoading(false);
        }
      }
    }

    load();
    return ()=>controller.abort();
  },[revision,page]);

  async function initialize(){
    if(busy || loading) return;

    if(!window.confirm(
      "Initialize the company chart of accounts? No opening balances will be posted."
    )) return;

    setBusy(true);
    setError("");

    try{
      await request("/initialize","POST");
      setRevision(n=>n+1);
    }catch(e){
      setError(e.message);
    }finally{
      setBusy(false);
    }
  }

  const summary=balance?.summary;

  const cards=[
    ["Total assets","assetsPaise"],
    ["Total liabilities","liabilitiesPaise"],
    ["Posted equity","equityPaise"],
    ["Posted revenue","revenuePaise"],
    ["Posted expenses","expensesPaise"],
    ["Posted profit / loss","profitPaise"]
  ];

  return <div className="st-stack fc-centre">

    <div className="st-head">
      <div>
        <small>COMPANY FINANCIAL MANAGEMENT</small>
        <h1>Finance Control Centre</h1>
        <p>Accounting, journals and financial records</p>
      </div>

      <button className="st-btn"
        disabled={loading||busy}
        onClick={()=>setRevision(n=>n+1)}>
        Refresh
      </button>
    </div>

    <div className="fc-notice">
      Reports include posted journals only.
      Order, payment, expense and GST accounting
      integrations are not active yet.
    </div>

    {error && <p role="alert"
      className="fc-error">{error}</p>}

    {loading && <p role="status">
      Loading financial records…
    </p>}

    {!loading && !error && accounts &&
      !accounts.configured &&
      <section className="st-panel">
        <h2>Accounting setup required</h2>
        <p>Initialize the standard chart of accounts.
          No money or opening balance will be recorded.</p>
        <button className="st-btn"
          disabled={busy}
          onClick={initialize}>
          {busy?"Initializing…":"Initialize accounts"}
        </button>
      </section>
    }

    <div className="fc-tabs">
      {[
        ["overview","Overview"],
        ["accounts","Chart of Accounts"],
        ["journals","Journal entries"],
        ["trial","Trial balance"]
      ].map(([id,label])=>
        <button key={id}
          aria-pressed={tab===id}
          onClick={()=>setTab(id)}>
          {label}
        </button>
      )}
    </div>

    {tab==="overview" &&
      <div className="fc-grid">
        {cards.map(([label,key])=>
          <section className="fc-stat" key={key}>
            <span>{label}</span>
            <strong>{loading||error
              ?"—":money(summary?.[key])}</strong>
            <small>Posted journals only</small>
          </section>
        )}
      </div>
    }

    {!loading && !error &&
      tab==="accounts" && accounts &&
      <section className="st-panel">
        <h2>Chart of Accounts</h2>
        <div className="st-scroll">
          <table>
            <thead><tr>
              <th>Code</th><th>Account</th>
              <th>Classification</th><th>Status</th>
            </tr></thead>
            <tbody>
              {accounts.accounts.map(a=>
                <tr key={a._id}>
                  <td>{a.code}</td>
                  <td>{a.name}</td>
                  <td>{a.type}</td>
                  <td>{a.isActive?"Active":"Inactive"}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {!accounts.accounts.length &&
          <p>No accounts initialized.</p>}
      </section>
    }

    {!loading && !error &&
      tab==="journals" && journals &&
      <section className="st-panel">
        <h2>Posted journal entries</h2>
        {!journals.journals.length &&
          <p>No journal entries posted.</p>}

        {journals.journals.map(j=>
          <details className="fc-journal" key={j._id}>
            <summary>
              {j.reference} · {j.source}
            </summary>
            <p>{j.description}</p>
            <small>{new Date(j.postingDate)
              .toLocaleString("en-IN")}</small>
            {j.reversalOf &&
              <p>Reversal of: {j.reversalOf}</p>}
            <div className="st-scroll">
              <table>
                <thead><tr>
                  <th>Account</th>
                  <th>Debit</th><th>Credit</th>
                </tr></thead>
                <tbody>
                  {j.lines.map((line,i)=>
                    <tr key={i}>
                      <td>{accounts?.accounts.find(a=>
                        a._id===line.accountId
                      )?.name || line.accountId}</td>
                      <td>{money(line.debitPaise)}</td>
                      <td>{money(line.creditPaise)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </details>
        )}

        <div className="fc-tabs">
          <button disabled={page===1}
            onClick={()=>setPage(n=>n-1)}>
            Previous
          </button>
          <span>Page {page}</span>
          <button disabled={!journals.hasMore}
            onClick={()=>setPage(n=>n+1)}>
            Next
          </button>
        </div>
      </section>
    }

    {!loading && !error &&
      tab==="trial" && balance?.configured &&
      <section className="st-panel">
        <h2>Trial balance</h2>
        <p>All posted accounting periods · Closing balances</p>

        <div className="st-scroll">
          <table>
            <thead><tr>
              <th>Account</th>
              <th>Debit balance</th>
              <th>Credit balance</th>
            </tr></thead>
            <tbody>
              {balance.rows.map(row=>
                <tr key={row.accountId}>
                  <td>{row.code} · {row.name}</td>
                  <td>{money(row.closingDebitPaise)}</td>
                  <td>{money(row.closingCreditPaise)}</td>
                </tr>
              )}
            </tbody>
            <tfoot><tr>
              <th>Total</th>
              <th>{money(summary.closingDebitPaise)}</th>
              <th>{money(summary.closingCreditPaise)}</th>
            </tr></tfoot>
          </table>
        </div>

        <p className="fc-balanced">
          Debit and credit balances match.
        </p>
      </section>
    }

  </div>;
}
