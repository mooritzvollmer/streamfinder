export function createSharing(React, api, IconLabel, Page, Notice) {
  const { useEffect, useRef, useState } = React;

  function ShareControl({ item, list, restricted, notify }) {
    const [share, setShare] = useState(null);
    const [busy, setBusy] = useState(false);
    const dialog = useRef(null);
    const input = useRef(null);
    useEffect(() => {
      if (!share) return;
      const element = dialog.current;
      element.showModal();
      return () => element.close();
    }, [share]);

    async function prepare() {
      if (restricted) return notify({ text: restricted });
      if (busy) return;
      const url = new URL(item ? "/title" : "/", location.origin);
      if (item) {
        url.search = new URLSearchParams({ type: item.type, id: item.id });
        const intro = item.type === "tv" ? "Diese Serie" : "Diesen Film";
        setShare({ title: item.title, text: intro + " habe ich bei Streamfinder entdeckt: „" + item.title + "“. Schau mal!", url: url.href });
        return;
      }
      setBusy(true);
      try {
        const { token } = await api("list-share", { method: "POST", body: { list_id: list.id } });
        url.searchParams.set("liste", token);
        setShare({ title: list.name, text: "Schau mal in meine Watchlist „" + list.name + "“ bei Streamfinder!", url: url.href });
      } catch (error) { notify({ text: error.message, error: true }); }
      finally { setBusy(false); }
    }

    async function send() {
      try { await navigator.share(share); }
      catch (error) { if (error.name !== "AbortError") input.current?.select(); }
    }
    async function copy() {
      try {
        await navigator.clipboard.writeText(share.text + "\n" + share.url);
        setShare(null);
        notify({ text: "Nachricht und Link kopiert." });
      } catch { input.current?.focus(); input.current?.select(); }
    }
    async function revoke() {
      setBusy(true);
      try {
        await api("list-share", { method: "DELETE", body: { list_id: list.id } });
        setShare(null);
        notify({ text: "Freigabe aufgehoben." });
      } catch (error) { notify({ text: error.message, error: true }); }
      finally { setBusy(false); }
    }

    const label = item ? (item.type === "tv" ? "Serie teilen" : "Film teilen") : "Liste teilen";
    return <>
      <button type="button" className="share-control" aria-disabled={restricted ? true : undefined}
        disabled={busy} onClick={prepare}><IconLabel icon="share">{label}</IconLabel></button>
      {share && <dialog ref={dialog} className="list-dialog sharing-dialog" aria-labelledby="share-heading"
        onCancel={() => setShare(null)} onClick={event => { if (event.target === dialog.current) setShare(null); }}>
        <div className="list-dialog-heading"><h2 id="share-heading">{label}</h2>
          <button type="button" className="dialog-close" aria-label="Schließen" onClick={() => setShare(null)}>×</button></div>
        {!item && <p>Wer den Link hat, kann die aktuelle Liste ansehen.</p>}
        <textarea ref={input} aria-label="Nachricht mit Freigabelink" readOnly value={share.text + "\n" + share.url} onFocus={event => event.target.select()}/>
        <div className="sharing-actions">
          {typeof navigator.share === "function" && <button type="button" className="dialog-submit" onClick={send}>Teilen …</button>}
          <button type="button" onClick={copy}>Nachricht kopieren</button>
          {!item && <button type="button" disabled={busy} onClick={revoke}>Freigabe aufheben</button>}
        </div>
      </dialog>}
    </>;
  }

  function SharedList({ token }) {
    const [data, setData] = useState(null);
    const [error, setError] = useState("");
    useEffect(() => {
      const controller = new AbortController();
      api("shared-list", { query: { token }, signal: controller.signal }).then(result => {
        if (!controller.signal.aborted) setData(result);
      }).catch(e => { if (!controller.signal.aborted) setError(e.message); });
      return () => controller.abort();
    }, [token]);
    function open(event) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      history.pushState({ detail: true }, "", event.currentTarget.href);
      dispatchEvent(new PopStateEvent("popstate"));
      window.scrollTo(0, 0);
    }
    return <Page narrow><section className="shared-list">
      <a className="shared-home" href="/">Zum Streamfinder</a>
      <p className="eyebrow">Geteilte Watchlist</p>
      <h1>{data?.name || "Geteilte Liste"}</h1>
      {error ? <p role="alert">{error}</p> : !data ? <Notice delay={400}>Liste wird geladen …</Notice> :
        data.items.length ? <><p>{data.items.length} Titel</p><ul>{data.items.map(item =>
          <li key={item.type + "-" + item.id}><a href={"/title?" + new URLSearchParams({ type: item.type, id: item.id })} onClick={open}>
            {item.poster && <img src={item.poster} alt="" loading="lazy"/>}
            <span><strong>{item.title}</strong><small>{[item.type === "tv" ? "Serie" : "Film", item.year].filter(Boolean).join(" · ")}</small></span>
          </a></li>)}</ul></> : <p>Diese Liste ist noch leer.</p>}
    </section></Page>;
  }
  return { ShareControl, SharedList };
}
