import {CompanyBooks,JournalTools,usePendingTransaction} from "./CompanyBooks";
import VoucherRegister from "./VoucherRegister";
import FinancialBooks from "./FinancialBooks";
import FinancialStatements from "./FinancialStatements";
import CustomLedgerForm from "./CustomLedgerForm";
import LedgerDirectory from "../components/LedgerDirectory";
import BalanceSheet from "./BalanceSheet";
import GeneralJournal from "./GeneralJournal";
import PeriodControl from "./PeriodControl";
import YearEndReview from "./YearEndReview";
import Procurement from "./Procurement";
import ProcurementReconciliation from "./ProcurementReconciliation";
import OpeningReadiness from "./OpeningReadiness";
import {useEffect,useState} from "react";
import API from "../../../../services/api";
import {getToken} from "../../../../utils/auth";
import "../styles/FinanceCentre.css";

function money(value){
  if(value===undefined || value===null) return "—";

  const n=BigInt(value);
  const abs=n<0n?-n:n;

  return (n<0n?"-":"")+"₹"+
    (abs/100n).toLocaleString("en-IN")+"."+
    String(abs%100n).padStart(2,"0");
}

async function request(path,method="GET",signal,body){
  const token=getToken();

  if(!token) throw Error("Session expired.");

  const response=await fetch(
    API+"/api/super-admin/finance"+path,{
      method,body,
      cache:"no-store",
      signal:signal || AbortSignal.timeout(body ? 45000 : 15000),
      headers:{
        Authorization:"Bearer "+token
      }
    }
  );

  const file=path.endsWith("/proof") && response.ok;
  const data=file ? await response.blob() : await response.json();

  if(getToken()!==token){
    throw Error("Session changed.");
  }

  if(file && data.type==="application/octet-stream")return data;
  if(!response.ok || !data.success){
    throw Error(data.message || "Finance request failed.");
  }

  return data;
}

export default function FinanceCentre(){
  const [tab,setTab]=useState("overview");
  const [hideZero,setHideZero]=useState(false);
  const [accounts,setAccounts]=useState(null);
  const [balance,setBalance]=useState(null);
  const [journals,setJournals]=useState(null);
  const [books,setBooks]=useState(null);
  const [bookError,setBookError]=useState("");
  const [message,setMessage]=useState("");
  const [contributor,setContributor]=useState("");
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
      setAccounts(null);setBooks(null);setBookError("");
      setBalance(null);
      setJournals(null);

      try{
        const a=await request("/accounts","GET",signal);

        if(controller.signal.aborted) return;
        setAccounts(a);

        if(a.configured){
          const [b,j,c]=await Promise.all([
            request("/trial-balance","GET",signal),
            request("/journals?page="+page+(contributor?"&contributor="+encodeURIComponent(contributor):""),"GET",signal),
            request("/company","GET",signal).catch(err=>({error:err.message}))
          ]);

          if(controller.signal.aborted) return;

          setBalance(b);
          setJournals(j);
          if(c.error)setBookError(c.error);else setBooks(c);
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
  },[revision,page,contributor]);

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

  function posted(result){
    setContributor("");
    setMessage(
      "Posted " +
      (result.voucherNumber || result.reference) +
      ". Check Vouchers for details."
    );
    setPage(1);
    setRevision(n=>n+1);
  }
  const pendingRequest=usePendingTransaction(books?.id);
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
      Manual entries only. Orders, bank feeds, online payments and GST are not synced.
    </div>

    {pendingRequest && !["entries","general-journal","opening-balance"].includes(tab) && (
      <div className="fc-notice fb-recovery-banner" role="status">
        <span>Transaction recovery needs attention before recording another entry.</span>
        <button className="st-btn" onClick={()=>setTab("entries")}>Open recovery</button>
      </div>
    )}
    {message && <p className="fc-balanced" role="status">{message}</p>}
    {bookError && <p role="alert" className="fc-error">Company books · {bookError}</p>}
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
        ["entries","Record entry"],
        ["general-journal","Journal Voucher"],
        ["opening-balance","Opening Balance"],
        ["period-control","Period Control"],
        ["year-end-review","Year-end Review"],
        ["procurement","Procurement"],
        ["procurement-reconciliation","Stock & Payables Review"],
        ["opening-readiness","Opening Review"],
        ["capital","Capital"],
        ["profit","Profit & loss"],
        ["vouchers","Vouchers"],
        ["books","Financial Books"],
        ["statements","Financial Statements"],
        ["balance-sheet","Balance Sheet"],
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

    {!loading && !error && books && ["overview","entries","capital","profit"].includes(tab) &&
      <CompanyBooks key={tab} tab={tab} books={books} accounts={accounts.accounts}
        request={request} money={money} posted={posted} switchTab={setTab} history={id=>{setPage(1);setContributor(id);setTab("journals");}}/>}
    {!loading && !error && tab==="procurement" && books &&
      <Procurement key={books.id} books={books} request={request} money={money} posted={posted}/>}
    {!loading && !error && tab==="procurement-reconciliation" && books && accounts?.configured &&
      <ProcurementReconciliation key={books.id} books={books} request={request} money={money}/>}
    {!loading && !error && tab==="year-end-review" && books && accounts?.configured &&
      <YearEndReview key={books.id} books={books} request={request} money={money}/>}
    {!loading && !error && tab==="period-control" && books && accounts?.configured &&
      <PeriodControl key={books.id} books={books} request={request} pending={pendingRequest}/>}
    {!loading && !error && ["general-journal","opening-balance"].includes(tab) && books && accounts?.configured &&
      <GeneralJournal key={books.id+":"+tab} opening={tab==="opening-balance"} books={books} accounts={accounts.accounts} request={request} money={money} posted={posted}/>}
    {!loading && !error && tab==="opening-readiness" && books &&
      <OpeningReadiness key={books.id} books={books} request={request} money={money}/>}
    {!loading && !error &&
      tab==="vouchers" && books && accounts &&
      <VoucherRegister
        books={books}
        accounts={accounts.accounts}
        request={request}
        money={money}
        posted={posted}
        revision={revision}
      />
    }

    {!loading && !error && tab==="balance-sheet" &&
      books && balance?.configured &&
      <BalanceSheet
        books={books}
        balance={balance}
        money={money}
      />
    }

    {!loading && !error && tab==="books" &&
      books && accounts?.configured &&
      <FinancialBooks
        key={books.id}
        books={books}
        accounts={accounts.accounts}
        request={request}
        money={money}
        revision={revision}
      />
    }

    {!loading && !error && tab==="statements" && books && accounts?.configured &&
      <FinancialStatements key={books.id} books={books} request={request} money={money} revision={revision}/>
    }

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
        {books && accounts.configured && <CustomLedgerForm key={books.id} books={books} accounts={accounts.accounts} groups={accounts.ledgerGroups} request={request} onCreated={a=>{setMessage("Ledger "+a.name+" created. No journal posted.");setRevision(n=>n+1);}}/>}
        <LedgerDirectory key={books?.id||"standard"} accounts={accounts.accounts} groups={accounts.ledgerGroups} books={books} request={request}
          onUpdated={a=>{setMessage("Ledger "+a.name+(a.isActive?" activated.":" deactivated."));setRevision(n=>n+1);}}/>
      </section>
    }

    {!loading && !error &&
      tab==="journals" && journals &&
      <section className="st-panel">
        <h2>Posted journal entries</h2>
        {books && <label className="fb-filter">Contributor
          <select value={contributor} onChange={e=>{setContributor(e.target.value);setPage(1);}}>
            <option value="">All entries</option>
            {books.people.map(p=><option value={p.id} key={p.id}>{p.name} · …{p.id.slice(-6)}</option>)}
          </select>
        </label>}
        {!journals.journals.length &&
          <p>No journal entries posted.</p>}

        {journals.journals.map(j=>
          <details className="fc-journal" key={j._id}>
            <summary>
              {j.reference} · {j.source}{j.reversedBy?" · Reversed":""}
            </summary>
            <p>{j.description}</p>
            {j.reversedBy && <p>Reversed by {j.reversedBy}</p>}
            {j.companyId && books && <JournalTools entry={j} books={books} request={request} posted={posted} money={money}/>}
            <small>{new Date(j.postingDate)
              .toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</small>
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

        <label className="fc-zero-toggle">
          <input
            type="checkbox"
            checked={hideZero}
            onChange={e=>setHideZero(e.target.checked)}
          />
          Hide zero balances
        </label>

        <p>
          Showing {balance.rows.filter(row=>
            !hideZero ||
            BigInt(row.closingDebitPaise)!==0n ||
            BigInt(row.closingCreditPaise)!==0n
          ).length} of {balance.rows.length} accounts
        </p>

        <div className="st-scroll">
          <table>
            <thead><tr>
              <th>Account</th>
              <th>Debit balance</th>
              <th>Credit balance</th>
            </tr></thead>
            <tbody>
              {balance.rows.filter(row=>
                !hideZero ||
                BigInt(row.closingDebitPaise)!==0n ||
                BigInt(row.closingCreditPaise)!==0n
              ).map(row=>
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
