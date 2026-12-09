export function ListCounts({ items }) {
  const movies = items.filter(item => item.type === "movie").length;
  const series = items.filter(item => item.type === "tv").length;
  if (!movies && !series) return null;
  return <span className="list-total">
    {movies > 0 && <><strong>{movies}</strong> Titel</>}
    {movies > 0 && series > 0 && " und "}
    {series > 0 && <><strong>{series}</strong> {series === 1 ? "Serie" : "Serien"}</>}
  </span>;
}

export function createListControls(React, api, Notice, IconLabel) {
  const { useEffect, useRef, useState } = React;

  function ListTrigger({ children = "Liste auswählen", onClick, label }) {
    return <button type="button" className="preview-action list-trigger" onClick={onClick} aria-haspopup="dialog" aria-label={label}>
      <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1"/></svg>
      <span>{children}</span>
      <svg className="list-chevron nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 9.5 5 5 5-5"/></svg>
    </button>;
  }

  function ListToolbar({ list, items, shareControl, onBrowse, onCreate, onRename, onDelete, canDelete }) {
    const menu = useRef(null);
    const trigger = useRef(null);
    const [expanded, setExpanded] = useState(false);
    useEffect(() => {
      if (!expanded) return;
      function outside(event) {
        if (!menu.current?.contains(event.target)) setExpanded(false);
      }
      function escape(event) {
        if (event.key === "Escape") {
          setExpanded(false);
          trigger.current?.focus();
        }
      }
      document.addEventListener("pointerdown", outside);
      document.addEventListener("keydown", escape);
      return () => {
        document.removeEventListener("pointerdown", outside);
        document.removeEventListener("keydown", escape);
      };
    }, [expanded]);
    function choose(action) {
      setExpanded(false);
      trigger.current?.focus();
      action();
    }
    const name = list?.name === "watchlist" ? "Allgemeine Watchlist" : list?.name;
    return <section className="list-tools" aria-label="Listenverwaltung">
      <div className="list-tools-caption"><span>Aktuelle Liste</span>{list && items && <ListCounts items={items}/>}</div>
      <div className="list-tools-row">
        <ListTrigger onClick={onBrowse} label={name ? "Liste wechseln: " + name : "Liste auswählen"}>{name || "Liste auswählen"}</ListTrigger>
        <div className="list-commands">
          {shareControl}
          <button type="button" className="list-create" aria-haspopup="dialog" onClick={onCreate}><IconLabel icon="add">Neue Liste</IconLabel></button>
          {list && list.name !== "watchlist" && <div ref={menu} className="list-more" onBlur={event => {
            if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
          }}>
            <button type="button" ref={trigger} className="list-more-trigger" aria-label="Weitere Listenaktionen" title="Weitere Listenaktionen" aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg></button>
            {expanded && <div className="list-options">
              <button type="button" onClick={() => choose(onRename)}>Umbenennen</button>
              <button type="button" disabled={!canDelete} onClick={() => choose(onDelete)}>Löschen</button>
            </div>}
          </div>}
        </div>
      </div>
    </section>;
  }

  function ListDialog({ mode, item, activeId, onClose, onSaved, onBrowse }) {
    const dialog = useRef(null);
    const nameInput = useRef(null);
    const [page, setPage] = useState(mode === "create" ? "name" : "pick");
    const [data, setData] = useState(null);
    const [selected, setSelected] = useState([]);
    const [name, setName] = useState("");
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    const [attempt, retry] = useState(0);
    const noun = item?.type === "tv" ? "Serie" : "Film";

    const savedIds = data?.saved_ids ?? [];
    const addedIds = selected.filter(id => !savedIds.includes(id));
    const removedIds = savedIds.filter(id => !selected.includes(id));
    const canSave = page === "name" ? Boolean(name.trim()) : addedIds.length > 0 || removedIds.length > 0;

    useEffect(() => {
      const element = dialog.current;
      element.showModal();
      return () => element.close();
    }, []);
    useEffect(() => {
      if (page === "name") nameInput.current?.focus();
    }, [page]);
    useEffect(() => {
      if (mode === "create") return;
      const controller = new AbortController();
      const query = item ? { media_id: item.id, media_type: item.type } : {};
      api("lists", { query, signal: controller.signal }).then(result => {
        if (!controller.signal.aborted) {
          setData(result);
          setSelected(result.saved_ids ?? []);
        }
      }).catch(e => { if (!controller.signal.aborted) setError(e.message); });
      return () => controller.abort();
    }, [item, mode, attempt]);

    function submitLabel() {
      if (saving) return "Wird gespeichert …";
      if (page === "name") return item ? "Liste speichern und " + noun + " hinzufügen" : "Liste speichern";
      return savedIds.length ? "Speichern" : noun + " hinzufügen";
    }

    async function save(event) {
      event.preventDefault();
      if (saving || !canSave) return;
      setSaving(true);
      setError("");
      let result;
      try {
        if (item) {
          result = await api("assignment", { method: "POST", body: {
            list_ids: addedIds, remove_list_ids: removedIds, new_name: page === "name" ? name.trim() : null,
            media_id: item.id, media_type: item.type, title: item.title,
            year: item.year, poster: item.poster, overview: item.overview
          } });
        } else {
          const { list } = await api("lists", { method: "POST", body: { name: name.trim() } });
          result = { created_id: list.id };
        }
      } catch (e) {
        setError(e.message); setSaving(false); return;
      }
      onClose();
      onSaved(result);
    }

    return <dialog ref={dialog} className="list-dialog" aria-labelledby="list-dialog-title"
      onCancel={event => { event.preventDefault(); if (!saving) onClose(); }}>
      <div className="list-dialog-heading">
        <h2 id="list-dialog-title">{page === "name" ? "Neue Liste" : "Deine Listen"}</h2>
        <button type="button" className="dialog-close" aria-label="Schließen" disabled={saving} onClick={onClose}>×</button>
      </div>
      {item && <p className="dialog-item-title">{item.title}</p>}
      <form onSubmit={save}>
        {page === "name" ? <label className="list-name-label">Listenname
          <input ref={nameInput} value={name} onChange={event => setName(event.target.value)} maxLength={80} required disabled={saving}/>
        </label> : <>
          {!data && !error && <Notice delay={400}>Listen werden geladen …</Notice>}
          {data && <div className="dialog-choices">
            {[...data.lists].sort((a,b) => Number(b.id === data.default_list_id) - Number(a.id === data.default_list_id)).map(list => {
              const label = list.id === data.default_list_id ? "Allgemeine Watchlist" : list.name;
              const count = <span className="dialog-list-count" role="img" aria-label={list.item_count + " Titel"}>{list.item_count}</span>;
              if (mode === "browse") return <button key={list.id} type="button" className="dialog-choice" aria-pressed={activeId === list.id}
                onClick={() => { onClose(); onBrowse(list.id); }}>
                <span className="dialog-choice-name">{label}</span>
                {count}
              </button>;
              const checked = selected.includes(list.id);
              return <label key={list.id} className="dialog-choice">
                <input type="checkbox" checked={checked} disabled={saving}
                  onChange={event => setSelected(event.target.checked ? [...selected, list.id] : selected.filter(id => id !== list.id))}/>
                <span className="dialog-choice-name">{label}</span>{checked && savedIds.includes(list.id) && <small>Gespeichert</small>}
                {count}
              </label>;
            })}
          </div>}
          {data && <button className="dialog-new" type="button" disabled={saving} onClick={() => { setError(""); setPage("name"); }}><IconLabel icon="add">Neue Liste</IconLabel></button>}
        </>}
        {error && <Notice error>{error}</Notice>}
        {!data && error && page === "pick" && <button type="button" onClick={() => { setError(""); retry(attempt + 1); }}>Erneut versuchen</button>}
        <div className="dialog-footer">
          {page === "name" && mode !== "create" && <button type="button" disabled={saving} onClick={() => { setError(""); setPage("pick"); }}>Zurück</button>}
          {(page === "name" || mode === "assign") && <button className="dialog-submit" type="submit"
            disabled={saving || !canSave}>
            {submitLabel()}
          </button>}
        </div>
      </form>
    </dialog>;
  }

  return { ListTrigger, ListDialog, ListToolbar };
}
