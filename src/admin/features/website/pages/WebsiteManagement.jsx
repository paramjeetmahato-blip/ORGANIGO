import { Fragment, useEffect, useRef, useState } from "react";

import {
  websiteContentApi as api,
  WEBSITE_PAGES
} from "../services/websiteContentApi";

import landingDefaults from "../../../../../backend/config/landingDefaults.json";
import WebsiteSection from "../../../../components/website/WebsiteSection";

import LandingSettings, {landingSettings} from "../components/LandingSettings";
import LandingPreview from "../components/LandingPreview";
import MediaUpload from "../components/MediaUpload";
import MediaSettings from "../components/MediaSettings";
import {
  uploadWebsiteMedia
} from "../services/websiteMediaApi";

import "../styles/WebsiteManagement.css";

const emptySection = () => ({
  enabled: true,
  heading: "",
  text: "",
  image: "",
  video: ""
});

export default function WebsiteManagement() {
  const [slug, setSlug] = useState("overview");
  const [pages, setPages] = useState([]);
  const [draft, setDraft] = useState(null);
  const [revision, setRevision] = useState(null);
  const [publishedMode,setPublishedMode]=useState("smart");
  const [version, setVersion] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(false);
  const [mobilePreview, setMobilePreview] = useState(false);
  const [history, setHistory] = useState(null);
  const [cursor, setCursor] = useState(null);
  const [reload, setReload] = useState(0);

  const [search, setSearch] = useState("");
  const [mediaLibrary,setMediaLibrary]=useState(null);
  const matching = WEBSITE_PAGES.filter(p =>
    (p.label + " " + p.group + " " + p.slug).toLowerCase().includes(search.trim().toLowerCase()));
  const visibleCount = draft?.sections.filter(s => s.enabled !== false).length || 0;
  const customerPath = slug === "landing" ? "/" : slug === "overview" ? "/about" : slug === "footer" ? "/shop" : "/about/" + slug;
  const lock = useRef(false);
  const nextLandingSection = slug === "landing" ? landingDefaults.sections.find(slot => !draft?.sections.some(s => s.slot === slot.slot)) : null;

  const selected = WEBSITE_PAGES.find(
    page => page.slug === slug
  );

  async function refreshDirectory(signal) {
    const result = await api.listPages(signal);
    setPages(result.pages);
  }

  useEffect(() => {
    const controller = new AbortController();

    Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        return refreshDirectory(controller.signal);
      }
    }).catch(err => {
      if (!controller.signal.aborted) {
        setError(err.message);
      }
    });

    return () => controller.abort();
  }, []);

  const [websiteScope, setWebsiteScope] = useState([slug, reload, selected.label]);

  if (!Object.is(websiteScope[0], slug) || !Object.is(websiteScope[1], reload) || !Object.is(websiteScope[2], selected.label)) {
    setWebsiteScope([slug, reload, selected.label]);
    setLoading(true);
    setDraft(null);
    setHistory(null);
    setPreview(false);
    setError("");
    setMessage("");
  }

  useEffect(() => {
    const controller = new AbortController();


    api.getPage(slug, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;

        const content = result.content;
        setPublishedMode(content?.published?.landingSettings?.entryMode||"smart");

        setDraft(content?.draft || result.template || {
          title: selected.label,
          sections: [emptySection()]
        });

        setRevision(content?.__v ?? null);
        setVersion(content?.version ?? 0);
        setDirty(false);
      })
      .catch(err => {
        if (!controller.signal.aborted) {
          setError(err.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [slug, reload, selected.label]);

  useEffect(() => {
    if (!dirty && !busy) return;

    function warn(event) {
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", warn);

    return () =>
      window.removeEventListener("beforeunload", warn);
  }, [dirty, busy]);

  function choosePage(next) {
    if (busy || loading || next === slug) return;

    if (dirty && !window.confirm(
      "Discard unsaved changes?"
    )) return;

    setSlug(next);
  }

  function updateDraft(value) {
    setDraft(value);
    setDirty(true);
    setMessage("");
  }

  function updateSection(index, field, value) {
    updateDraft({
      ...draft,
      sections: draft.sections.map((section, i) =>
        i === index
          ? { ...section, [field]: value }
          : section
      )
    });
  }

  function moveSection(index, direction) {
    const target = index + direction;
    const sections = [...draft.sections];

    if (target < 0 || target >= sections.length) return;

    [sections[index], sections[target]] =
      [sections[target], sections[index]];

    updateDraft({ ...draft, sections });
  }

  async function runAction(action) {
    if (lock.current || loading) return;

    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");

    try {
      await action();
    } catch (err) {
      setError(err.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function saveDraft() {
    if (!draft.title.trim()) return setError("Enter a page title before saving.");
    if(slug==="landing"){const s=landingSettings(draft.landingSettings);if(s.words.length<1||s.words.length>4||s.words.some(w=>!w.trim()||w.length>24)||!Number.isInteger(s.animationSpeed)||s.animationSpeed<600||s.animationSpeed>1100)return setError("Enter 1–4 animated words (24 characters max each) and an interval of 600–1100 ms.");}
    const missing = draft.sections.findIndex(s => !s.heading.trim() || !s.text.trim());
    if (missing >= 0) {
      document.getElementById("wc-block-" + missing)?.scrollIntoView({block:"center"});
      return setError("Complete the heading and text in section " + (missing + 1) + ".");
    }
    return runAction(async () => {
      const result = await api.saveDraft(
        slug, draft, revision
      );

      setRevision(result.revision);
      setVersion(result.version);
      setDirty(false);
      setMessage("Draft saved successfully.");

      await refreshDirectory();
    });
  }

  function publish() {
    if (dirty || revision === null) return;

    if (!window.confirm(
      "Publish this saved draft to the customer website?"
    )) return;

    return runAction(async () => {
      const result = await api.publish(slug, revision);

      setRevision(result.revision);
      setVersion(result.version);
      setHistory(null);
      if(slug==="landing")setPublishedMode(draft.landingSettings?.entryMode||"smart");
      setMessage("Content published successfully.");

      await refreshDirectory();
    });
  }

  function loadHistory(more = false) {
    return runAction(async () => {
      const result = await api.history(
        slug, more ? cursor : null
      );

      setHistory(previous =>
        more
          ? [...(previous || []), ...result.revisions]
          : result.revisions
      );

      setCursor(result.nextCursor);
    });
  }

  function restore(oldVersion) {
    if (!window.confirm(
      "Replace the current draft with version " +
      oldVersion + "? Published content will remain unchanged."
    )) return;

    return runAction(async () => {
      await api.restore(slug, oldVersion, revision);

      const result = await api.getPage(slug);

      setDraft(result.content.draft);
      setRevision(result.content.__v);
      setVersion(result.content.version);
      setDirty(false);
      setMessage("Previous version restored to draft.");

      await refreshDirectory();
    });
  }

  return (
    <div className="website-cms">
      <header className="wc-heading">
        <div>
          <span className="wc-eyebrow">SUPER ADMIN</span>
          <h1>Website Management</h1>
          <p>Manage website content, policies and media.</p>
        </div>
        <span className="wc-secure">Restricted workspace</span>
      </header>

      <div className="wc-stats">
        <div>
          <small>Managed pages</small>
          <strong>{WEBSITE_PAGES.length}</strong>
        </div>
        <div>
          <small>Published pages</small>
          <strong>
            {pages.length
              ? pages.filter(p => p.publishedAt).length
              : "—"}
          </strong>
        </div>
        <div>
          <small>Draft only</small>
          <strong>
            {pages.length
              ? pages.filter(p => p.exists && !p.publishedAt).length
              : "—"}
          </strong>
        </div>
      </div>

      <div className="wc-workspace">
        <aside className="wc-sidebar">
          <h2>Website pages</h2>
          <input type="search" aria-label="Search website pages" placeholder="Find a page or policy"
            value={search} onChange={e => setSearch(e.target.value)} />
          {!matching.length && <p>No matching pages</p>}

          {[...new Set(matching.map(p => p.group))]
            .map(group => (
              <div className="wc-group" key={group}>
                <small>{group}</small>

                {matching.filter(
                  p => p.group === group
                ).map(page => (
                  <button
                    type="button"
                    key={page.slug}
                    disabled={busy || loading}
                    className={slug === page.slug ? "active" : ""}
                    onClick={() => choosePage(page.slug)}
                  >
                    <span>{page.label}</span>
                    <span
                      className={
                        pages.find(p => p.slug === page.slug)
                          ?.publishedAt
                          ? "wc-dot live"
                          : "wc-dot"
                      }
                    />
                  </button>
                ))}
              </div>
            ))}
        </aside>

        <main className="wc-editor">
          <div className="wc-editor-header">
            <div>
              <h2>{selected.label}</h2>
              <small>
                {version
                  ? "Published version " + version
                  : "Using site defaults"}
                {dirty ? " · Unsaved changes" : ""}
              </small>
            </div>

            <button
              type="button"
              disabled={busy || loading}
              onClick={() => {
                if (!dirty || window.confirm(
                  "Discard unsaved changes and reload?"
                )) setReload(n => n + 1);
              }}
            >
              Reload
            </button>
          </div>

          {error && (
            <div className="wc-error" role="alert">
              {error}
            </div>
          )}

          {message && (
            <div className="wc-success" role="status">
              {message}
            </div>
          )}

          {loading && <p>Loading website content...</p>}

          {!loading && draft && (
            <>
              <div className="wc-writing">
                <span>{visibleCount} visible · {draft.sections.length - visibleCount} hidden</span>
                <a href={customerPath} target="_blank" rel="noopener noreferrer">Open live page ↗</a>
                {draft.sections.length > 1 && <select value="" aria-label="Go to section" onChange={e =>
                  document.getElementById("wc-block-" + e.target.value)?.scrollIntoView({block:"start"})}>
                  <option value="">Jump to section</option>
                  {draft.sections.map((s,i) => <option key={i} value={i}>{i+1}. {s.heading || "Untitled"}</option>)}
                </select>}
              </div>
              <fieldset disabled={busy}>
                {slug==="landing"&&<><LandingSettings publishedMode={publishedMode} dirty={dirty} value={draft.landingSettings} onChange={value=>updateDraft({...draft,landingSettings:value})}/><button type="button" onClick={()=>runAction(async()=>{setMediaLibrary((await api.mediaLibrary()).assets);})}>Load existing website media library</button>{mediaLibrary&&<small> {mediaLibrary.length} attached media references available for reuse.</small>}</>}
                <label>
                  {slug === "footer" ? "Internal footer title" : "Page title and footer link"}
                  <input
                    value={draft.title}
                    maxLength={160}
                    onChange={e => updateDraft({
                      ...draft,
                      title: e.target.value
                    })}
                  />
                </label>

                {draft.sections.map((section, index) => (
                  <article className="wc-section" id={"wc-block-" + index} key={index}>
                    {slug === "landing" && <p><strong>Landing position:</strong> {landingDefaults.sections.find(item=>item.slot===section.slot)?.heading || section.slot}</p>}
                    <div className="wc-section-header">
                      <strong>Section {index + 1}</strong>
                      <label style={{display:"flex",alignItems:"center",gap:8}}>
                        <input type="checkbox" checked={section.enabled !== false}
                          onChange={e => updateSection(index, "enabled", e.target.checked)} />
                        {slug === "landing" && ["hero","harvest","feast","mart","school","office","home"].includes(section.slot) ? "Use custom content (essential navigation stays visible)" : "Visible to customers"}
                      </label>

                      <div className="wc-tools">
                        <button
                          type="button"
                          aria-label="Move section up"
                          disabled={slug === "landing" || index === 0}
                          onClick={() => moveSection(index, -1)}
                        >↑</button>

                        <button
                          type="button"
                          aria-label="Move section down"
                          disabled={slug === "landing" || index === draft.sections.length - 1}
                          onClick={() => moveSection(index, 1)}
                        >↓</button>

                        <button
                          type="button"
                          className="wc-remove"
                          onClick={() => {
                            if (!window.confirm(
                              "Remove this section?"
                            )) return;

                            updateDraft({
                              ...draft,
                              sections: draft.sections.filter(
                                (_, i) => i !== index
                              )
                            });
                          }}
                        >Remove</button>
                      </div>
                    </div>

                    <label>
                      {slug === "faqs" ? "Question" : "Heading"}
                      <input
                        maxLength={160}
                        value={section.heading}
                        onChange={e => updateSection(
                          index, "heading", e.target.value
                        )}
                      />
                    </label>

                    {slug==="landing"&&["restaurant","retail","supplier","career"].includes(section.slot)&&
                      <label>Card destination<select value={section.partnerTarget||""} onChange={e=>updateSection(index,"partnerTarget",e.target.value)}>
                        <option value="">{section.slot==="career"?"Careers":"Partner information"}</option>
                        <option value="/about/contact">Contact us</option>
                      </select></label>}
                    {slug==="landing"&&["harvest","feast","mart","school","office","home","daily","restaurant","retail","supplier","career"].includes(section.slot)&&<label>Card action label (optional)<input maxLength={40} value={section.ctaLabel||""} onChange={e=>updateSection(index,"ctaLabel",e.target.value)}/></label>}
                    <label>
                      {slug === "faqs" ? "Answer" : "Body text"}
                      <textarea
                        rows={Math.min(14,Math.max(3,section.text.split("\n").length + Math.ceil(section.text.length / 75)))}
                        placeholder="Write a paragraph here. Press Enter to start a new line."
                        maxLength={12000}
                        value={section.text}
                        onChange={e => updateSection(
                          index, "text", e.target.value
                        )}
                      />
                      <small className="wc-count">{section.text.length.toLocaleString()} / 12,000</small>
                    </label>
<details className="wc-attachments">
<summary>{section.image || section.video ? "Manage attached media" : "Add image or video"}</summary>
<div className="wc-media">
  {(slug==="landing"&&section.slot==="hero"?["image","mobileImage","video"]:["image","video"]).map(field => {const type=field==="video"?"video":"image";const Wrapper=slug==="landing"?"div":Fragment;return <Wrapper key={field}>{field==="mobileImage"&&<strong>Mobile hero photograph</strong>}<MediaUpload
      type={type}
      value={section[field] || ""}
      disabled={busy}
      onUpload={(file, onProgress) =>
        runAction(async () => {
          const url = await uploadWebsiteMedia(
            file,
            type,
            onProgress
          );

          updateSection(index, field, url);

          setMessage(
            "Media uploaded. Save draft to keep changes."
          );
        })
      }
      onRemove={() => {
        if (window.confirm(
          "Remove media from this draft?"
        )) {
          updateSection(index, field, "");
        }
      }}
    />
    {slug==="landing"&&mediaLibrary&&<label>Choose existing {type}<select value="" onChange={e=>{if(e.target.value)updateSection(index,field,e.target.value);}}><option value="">Choose media</option>{mediaLibrary.filter(a=>a.type===type).map(a=><option key={a.url} value={a.url}>{a.label}</option>)}</select></label>}
    </Wrapper>;})}
</div>
{slug==="landing"&&section.slot==="hero"&&<label>Mobile photo position<select value={section.mobilePosition||"center"} onChange={e=>updateSection(index,"mobilePosition",e.target.value)}>{["center","top","bottom","left","right"].map(v=><option key={v}>{v}</option>)}</select></label>}
<MediaSettings
  fixedLayout={slug==="landing"}
  section={section}
  disabled={busy}
  onChange={(field, value) =>
    updateSection(index, field, value)
  }
  onPosterUpload={(file, onProgress) =>
    runAction(async () => {
      const url = await uploadWebsiteMedia(
        file,
        "image",
        onProgress
      );

      updateSection(index, "poster", url);

      setMessage(
        "Video thumbnail uploaded. Save draft."
      );
    })
  }
/>
</details>
                  </article>
                ))}

                <button
                  type="button"
                  className="wc-add"
                  disabled={draft.sections.length >= 40 || (slug === "landing" && !nextLandingSection)}
                  onClick={() => updateDraft({
                    ...draft,
                    sections: [...draft.sections, slug === "landing" ? {...emptySection(), ...nextLandingSection} : emptySection()]
                  })}
                >
                  + Add content section
                </button>
              </fieldset>

              <div className="wc-actions">
                <small>{dirty ? "Save changes before publishing" : revision === null ? "Save a draft to start" : "Only published changes are public"}</small>
                <button
                  disabled={busy}
                  onClick={() => {
                    setPreview(v => !v);
                    if (!preview) requestAnimationFrame(() => document.querySelector(".wc-preview")?.scrollIntoView({block:"start"}));
                  }}
                >
                  {preview ? "Close preview" : "Preview"}
                </button>

                <button
                  disabled={busy || revision === null}
                  onClick={() => loadHistory()}
                >
                  Version history
                </button>

                <button
                  disabled={busy || (!dirty && revision !== null)}
                  onClick={saveDraft}
                >
                  Save draft
                </button>

                <button
                  className="wc-primary"
                  disabled={busy || dirty || revision === null || (!visibleCount && !["footer","licenses"].includes(slug))}
                  onClick={publish}
                >
                  Publish
                </button>
              </div>

              {busy && <p role="status">Processing request...</p>}

              {preview && (
                <section className="wc-preview">
                  <div className="wc-section-header">
                    <strong>Draft preview</strong>

                    <button onClick={() =>
                      setMobilePreview(v => !v)
                    }>
                      {mobilePreview
                        ? "Desktop view"
                        : "Mobile view"}
                    </button>
                  </div>

                  {slug==="landing"?<LandingPreview draft={draft} mobile={mobilePreview}/>:<div className={
                    mobilePreview
                      ? "wc-preview-page mobile"
                      : "wc-preview-page"
                  }>
                    {slug !== "footer" && <h2>{draft.title}</h2>}
                    {!visibleCount && <p>No visible sections.</p>}

                    {draft.sections.map((section, i) => (
                      <WebsiteSection
                        key={i}
                        section={section}
                        mobilePreview={mobilePreview}
                      />
                    ))}
                  </div>}
                </section>
              )}

              {history !== null && (
                <section className="wc-history">
                  <h2>Publishing history</h2>

                  {!history.length && (
                    <p>No published versions yet.</p>
                  )}

                  {history.map(item => (
                    <div className="wc-history-row" key={item.version}>
                      <div>
                        <strong>Version {item.version}</strong>
                        <small>
                          {new Date(item.publishedAt).toLocaleString()}
                        </small>
                      </div>

                      <button
                        disabled={busy}
                        onClick={() => restore(item.version)}
                      >
                        Restore to draft
                      </button>
                    </div>
                  ))}

                  {cursor !== null && (
                    <button
                      disabled={busy}
                      onClick={() => loadHistory(true)}
                    >
                      Load more
                    </button>
                  )}
                </section>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
