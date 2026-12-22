(async () => {
  // Taxly Coretax extractor — READ-ONLY: hanya outputinvoice/list, outputinvoice/view, outputinvoice/xml-monitoring, tinsearch/search.
  const VER = "5";
  const old = document.getElementById("txly-x"); if (old) old.remove();
  const box = document.createElement("div"); box.id = "txly-x";
  box.style.cssText = "position:fixed;z-index:2147483647;right:16px;bottom:16px;width:min(420px,calc(100vw - 32px));background:rgb(15,58,65);color:rgb(255,255,255);font:14px/1.45 system-ui,sans-serif;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.35);padding:16px";
  document.body.appendChild(box);
  const show = (html) => { box.innerHTML = '<div style="font-weight:800;font-size:15px;margin-bottom:6px">Taxly · Ekstrak Coretax</div>' + html; };
  const btn = (id, label, bg) => `<button id="${id}" style="min-height:44px;padding:0 16px;border:0;border-radius:10px;background:${bg};color:rgb(15,58,65);font-weight:800;font-size:14px;margin:10px 8px 0 0;cursor:pointer">${label}</button>`;
  const fail = (msg) => { show(`<div style="color:rgb(255,180,168)">${msg}</div>` + btn("txly-c", "Tutup", "rgb(221,221,221)")); document.getElementById("txly-c").onclick = () => box.remove(); };

  if (!/coretaxdjp\.pajak\.go\.id/.test(location.host) || !/\/output-tax/.test(location.pathname)) {
    return fail("Buka dulu Coretax → e-Faktur → <b>Pajak Keluaran</b>, lalu jalankan lagi.");
  }

  // 1) Ambil header login dari request tabel Coretax sendiri (klik ↻ = muat ulang tabel, read-only)
  show("Mengambil sesi login…");
  const P = XMLHttpRequest.prototype, oOpen = P.open, oSet = P.setRequestHeader, oSend = P.send;
  let H = null, listBody = null;
  P.open = function (m, u) { this.__tu = String(u); this.__th = {}; return oOpen.apply(this, arguments); };
  P.setRequestHeader = function (k, v) { if (this.__th) this.__th[k] = v; return oSet.apply(this, arguments); };
  P.send = function (b) { if (/einvoiceportal\/api\/outputinvoice\/list/.test(this.__tu || "") && this.__th?.Authorization) { H = { ...this.__th }; try { listBody = JSON.parse(b); } catch (_) {} } return oSend.apply(this, arguments); };
  const restore = () => { P.open = oOpen; P.setRequestHeader = oSet; P.send = oSend; };
  const refresh = [...document.querySelectorAll("button")].find(b => b.querySelector(".pi-refresh"));
  if (!refresh) { restore(); return fail("Tombol ↻ di atas tabel tidak ketemu. Format Coretax mungkin berubah — pakai prompt Claude di Taxly."); }
  refresh.click();
  for (let i = 0; i < 40 && !H; i++) await new Promise(r => setTimeout(r, 250));
  restore();
  if (!H || !listBody?.TaxpayerAggregateIdentifier) return fail("Sesi login tidak terbaca. Login ulang Coretax, buka Pajak Keluaran, lalu jalankan lagi.");
  const TP = listBody.TaxpayerAggregateIdentifier;

  const post = async (path, body) => {
    for (let a = 0; ; a++) {
      const r = await fetch("/einvoiceportal/api/" + path, { method: "POST", headers: H, body: JSON.stringify(body) });
      if (r.status === 401) throw new Error("Sesi Coretax habis. Login ulang lalu jalankan lagi.");
      if ((r.status === 429 || r.status >= 500) && a < 3) { await new Promise(res => setTimeout(res, 1500 * (a + 1))); continue; }
      if (!r.ok) throw new Error(`${path} gagal (${r.status})`);
      return r.json();
    }
  };

  // 0) Pilih sumber: batch upload XML (XML Monitoring) atau rentang tanggal
  const pad = (n) => String(n).padStart(2, "0");
  const now = new Date(); const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  let last = {}; try { last = JSON.parse(localStorage.getItem("txly-range") || "{}"); } catch (_) {}
  const field = "width:100%;min-height:42px;border-radius:9px;border:0;padding:0 10px;font:15px system-ui;color:rgb(15,58,65);background:rgb(255,255,255)";
  const inp = (id, v) => `<input id="${id}" type="date" value="${v}" style="${field}">`;
  const esc = (t) => String(t ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  show("Membaca daftar upload XML…");
  let uploads = [];
  try {
    const j = await post("outputinvoice/xml-monitoring", { TaxpayerAggregateIdentifier: TP, EinvoiceMenuType: "Outgoing", First: 0, Rows: 10, SortField: "", SortOrder: 1, Filters: [], LanguageId: "id-ID" });
    uploads = (j?.Payload?.Data || []).filter(u => u && u.FileName && /CREATE/i.test(u.SourceAction || "") && /FINISHED/i.test(u.Status || ""));
  } catch (_) { uploads = []; }
  const nOf = (u) => +((/(\d+)\s*Invoice/i.exec(u.ErrorMessage || "") || [])[1] || 0);
  const fmtDT = (t) => { const d = new Date(t); return isNaN(d) ? "" : `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const upList = uploads.map((u, k) => `<label style="display:flex;gap:8px;align-items:flex-start;padding:7px 8px;border-radius:9px;background:rgba(255,255,255,.08);margin-top:5px;cursor:pointer">
      <input type="radio" name="txly-up" value="${k}" ${k === 0 ? "checked" : ""} style="width:18px;height:18px;margin-top:2px">
      <span style="min-width:0"><span style="display:block;font-weight:700;font-size:13px;overflow-wrap:anywhere">${esc(u.FileName)}</span><span style="font-size:12px;opacity:.75">${fmtDT(u.CreationDate)} · ${nOf(u)} faktur</span></span></label>`).join("");
  show(`<div style="display:flex;gap:6px;margin-top:2px">
      <button id="txly-m-b" style="flex:1;min-height:38px;border:0;border-radius:9px;font-weight:800;cursor:pointer">Batch upload</button>
      <button id="txly-m-t" style="flex:1;min-height:38px;border:0;border-radius:9px;font-weight:800;cursor:pointer">Tanggal</button></div>
    <div id="txly-pane-b" style="max-height:300px;overflow:auto;margin-top:6px">${uploads.length ? upList : '<div style="font-size:12.5px;opacity:.8;margin-top:6px">Daftar upload XML tidak terbaca. Pakai pilihan Tanggal.</div>'}
      <div style="font-size:12px;opacity:.75;margin-top:6px">Mengambil faktur yang dibuat Coretax dari file XML itu.</div></div>
    <div id="txly-pane-t" style="margin-top:6px"><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <label style="font-size:12.5px;opacity:.8">Dari tanggal${inp("txly-d1", last.d1 || todayStr)}</label>
      <label style="font-size:12.5px;opacity:.8">Sampai tanggal${inp("txly-d2", last.d2 || todayStr)}</label></div>
    <label style="display:block;font-size:12.5px;opacity:.8;margin-top:8px">Ambil N faktur terbaru (kosong = semua)<input id="txly-n" type="number" min="1" inputmode="numeric" value="${last.n || ""}" placeholder="semua" style="${field}"></label>
    <label style="display:flex;gap:8px;align-items:center;font-size:13px;margin-top:8px;cursor:pointer"><input id="txly-xml" type="checkbox" ${last.xml === false ? "" : "checked"} style="width:18px;height:18px"> Hanya yang di-import lewat XML</label>
    <div style="font-size:12px;opacity:.75;margin-top:6px">Hanya faktur CREATED. Tanggal = tanggal faktur.</div></div>` + btn("txly-go", "Ambil", "rgb(242,181,68)") + btn("txly-c", "Batal", "rgb(221,221,221)"));
  let mode = uploads.length && last.mode !== "tanggal" ? "batch" : "tanggal";
  const setMode = (m) => { mode = m;
    document.getElementById("txly-pane-b").style.display = m === "batch" ? "block" : "none";
    document.getElementById("txly-pane-t").style.display = m === "tanggal" ? "block" : "none";
    for (const [id, mm] of [["txly-m-b", "batch"], ["txly-m-t", "tanggal"]]) { const b = document.getElementById(id); b.style.background = m === mm ? "rgb(242,181,68)" : "rgba(255,255,255,.12)"; b.style.color = m === mm ? "rgb(15,58,65)" : "rgb(255,255,255)"; } };
  document.getElementById("txly-m-b").onclick = () => setMode("batch");
  document.getElementById("txly-m-t").onclick = () => setMode("tanggal");
  setMode(mode);
  document.getElementById("txly-c").onclick = () => box.remove();
  const range = await new Promise(res => { document.getElementById("txly-go").onclick = () => {
    const pick = document.querySelector('input[name="txly-up"]:checked');
    res({ mode, up: pick ? uploads[+pick.value] : null, d1: document.getElementById("txly-d1").value, d2: document.getElementById("txly-d2").value, n: Math.max(0, parseInt(document.getElementById("txly-n").value, 10) || 0), xml: document.getElementById("txly-xml").checked });
  }; });
  if (range.mode === "batch" && !range.up) return fail("Pilih salah satu file upload dulu.");
  if (range.mode === "tanggal" && (!range.d1 || !range.d2)) return fail("Isi kedua tanggal dulu.");
  if (range.d1 > range.d2) [range.d1, range.d2] = [range.d2, range.d1];
  try { localStorage.setItem("txly-range", JSON.stringify({ d1: range.d1, d2: range.d2, n: range.n, xml: range.xml, mode: range.mode })); } catch (_) {}
  const fmtD = (d) => d.split("-").reverse().join("/");
  const rangeLabel = range.mode === "batch" ? range.up.FileName : (range.d1 === range.d2 ? fmtD(range.d1) : `${fmtD(range.d1)} – ${fmtD(range.d2)}`);

  try {
    // 2) Daftar faktur CREATED pada tanggal yang dipilih. Ambil per masa (bulan) lalu saring per tanggal di sini.
    show(`Membaca faktur CREATED ${esc(rangeLabel)}…`);
    const months = [];
    if (range.mode === "tanggal") for (let y = +range.d1.slice(0, 4), m = +range.d1.slice(5, 7); y * 12 + m <= +range.d2.slice(0, 4) * 12 + +range.d2.slice(5, 7); m === 12 ? (y++, m = 1) : m++) months.push([y, m]);
    const statusF = { PropertyName: "TaxInvoiceStatus", Value: ["CREATED"], MatchMode: "contains", CaseSensitive: true, AsString: false };
    const fetchAll = async (filters) => {
      const out = [], seen = new Set();
      for (let page = 0; page < 80; page++) {
        const j = await post("outputinvoice/list", { SellerTaxpayerAggregateIdentifier: TP, First: page * 50, Rows: 50, SortField: "", SortOrder: 1, Filters: [...filters, statusF], LanguageId: "en-US", TaxpayerAggregateIdentifier: TP });
        const d = j?.Payload?.Data;
        if (!Array.isArray(d)) throw new Error("Format daftar faktur berubah.");
        const good = d.filter(x => x && x.RecordId && !seen.has(x.RecordId));
        good.forEach(x => { seen.add(x.RecordId); out.push(x); });
        show(`Membaca faktur CREATED ${esc(rangeLabel)}… (${out.length} dibaca)`);
        if (d.length < 50 || !good.length) break;
      }
      return out;
    };
    const inRange = (x) => { const t = String(x.TaxInvoiceDate || "").slice(0, 10); return t >= range.d1 && t <= range.d2; };
    const masaFilter = (y, m) => [
      { PropertyName: "TaxInvoicePeriod", Value: "TD.007" + pad(m), MatchMode: "equals", CaseSensitive: true, AsString: false },
      { PropertyName: "TaxInvoiceYear", Value: String(y), MatchMode: "equals", CaseSensitive: true, AsString: false },
    ];
    let rows, totalTgl, pilihan = "";
    if (range.mode === "batch") {
      // Faktur hasil satu file XML: dibuat Coretax di antara waktu upload dan selesai proses
      const U = range.up, want = nOf(U);
      const t0 = new Date(U.CreationDate).getTime() - 15000, t1 = new Date(U.LastUpdatedDate || U.CreationDate).getTime() + 180000;
      const inBatch = (x) => { const t = new Date(x.CreationDate).getTime(); return t >= t0 && t <= t1 && String(x.InputMethod || "XML").toUpperCase() === "XML"; };
      const ud = new Date(U.CreationDate); const ms = [];
      for (let k = 0; k < 3; k++) { const d = new Date(ud.getFullYear(), ud.getMonth() - k, 1); ms.push([d.getFullYear(), d.getMonth() + 1]); }
      let all = [];
      for (const [y, m] of ms) all.push(...await fetchAll(masaFilter(y, m)));
      rows = all.filter(inBatch);
      if (rows.length < want) { const extra = (await fetchAll([])).filter(inBatch); const ids = new Set(rows.map(r => r.RecordId)); rows.push(...extra.filter(r => !ids.has(r.RecordId))); }
      if (!rows.length) return fail(`Faktur dari ${esc(U.FileName)} tidak ketemu (mungkin sudah tidak berstatus CREATED). Pakai pilihan Tanggal.`);
      totalTgl = rows.length;
      pilihan = want && rows.length !== want ? `Coretax mencatat ${want} faktur, ketemu ${rows.length}` : "";
    } else {
      let all = [];
      for (const [y, m] of months) all.push(...await fetchAll(masaFilter(y, m)));
      rows = all.filter(inRange);
      // Cadangan: kalau kode masa ternyata beda, ambil semua CREATED lalu saring per tanggal
      if (!rows.length) rows = (await fetchAll([])).filter(inRange);
      if (!rows.length) return fail(`Tidak ada faktur CREATED dengan tanggal ${rangeLabel}.`);
      totalTgl = rows.length;
      if (range.xml) { rows = rows.filter(x => String(x.InputMethod || "").toUpperCase() === "XML"); if (!rows.length) return fail(`Ada ${totalTgl} faktur CREATED tanggal ${rangeLabel}, tapi tidak ada yang di-import lewat XML. Hilangkan centang "Hanya XML" kalau mau semua.`); }
      rows.sort((a, b) => String(b.CreationDate || "").localeCompare(String(a.CreationDate || "")));
      if (range.n && rows.length > range.n) rows = rows.slice(0, range.n);
      pilihan = [range.xml ? "hanya XML" : null, range.n ? `${range.n} terbaru` : null].filter(Boolean).join(", ");
    }
    if (rows.every(r => !("Reference" in r) && !("BuyerTIN" in r))) throw new Error("Format daftar faktur berubah (kolom hilang).");
    const skipped = []; // faktur draft kosong (dibuat tapi belum diisi) dilewati, bukan bikin gagal semua

    // 3) Detail + data NPWP pembeli, 4 sekaligus
    const tinCache = new Map(); const out = new Array(rows.length); let done = 0, idx = 0;
    const one = async (k) => {
      const r = rows[k];
      const v = await post("outputinvoice/view", { RecordIdentifier: r.RecordId, EinvoiceVATStatus: "VAT_VAT", TaxpayerAggregateIdentifier: TP });
      let fd = null;
      try { fd = typeof v?.Payload?.FormData === "string" ? JSON.parse(v.Payload.FormData) : (v?.Payload?.FormDataObj || null); } catch (_) {}
      const B = fd?.BuyerInformationData, T = fd?.TransactionDocumentData, D = fd?.TransactionDetailsData;
      if (!B || !T || !Array.isArray(D?.Rows) || !D.Rows.length || !(B.BuyerTIN || r.BuyerTIN)) {
        skipped.push(String(r.Reference || T?.Reference || "(tanpa nomor)"));
        out[k] = null; done++; show(`Membaca detail faktur ${done}/${rows.length}…`); return;
      }
      const tgl = String(T.InvoiceDate || r.TaxInvoiceDate || "").slice(0, 10);
      const npwp = B.BuyerTIN || r.BuyerTIN || "";
      if (npwp && !tinCache.has(npwp)) tinCache.set(npwp, post("tinsearch/search", { TIN: npwp, isSubmitted: "false", IsTransactionCode06: false, InvoicePeriod: tgl + "T00:00:00" }).then(j => j?.Payload?.Message || null).catch(() => null));
      const t = npwp ? await tinCache.get(npwp) : null;
      out[k] = {
        ref: String(T.Reference ?? r.Reference ?? ""),
        tanggal: tgl,
        npwp,
        nama: B.BuyerTaxpayerNameInClear || r.BuyerTaxpayerNameClear || "",
        alamatFaktur: B.BuyerTaxpayerAddress || "",
        idtku: String(B.BussinessCode || "").slice(-6),
        alamatTerdaftar: [...new Set(t?.Addresses || [])],
        cabang: (t?.ListOfAddressAndBranchId || []).map(c => ({ kode: c.BussinessCode, alamat: c.Address })),
        namaTerdaftar: t?.BuyerTaxpayerNameClear || t?.Name || "",
        status: r.TaxInvoiceStatus,
        kodeTransaksi: T.TransactionCode,
        dpp: D.FooterRow?.TaxBaseTotal ?? r.SellingPrice,
        dppNilaiLain: D.FooterRow?.OtherTaxBaseTotal ?? r.OtherTaxBase,
        ppn: D.FooterRow?.VATTotal ?? r.VAT,
        barang: D.Rows.map(x => ({ nama: x.Name, qty: x.Quantity, satuan: x.Unit, harga: x.UnitPrice, total: x.TotalPrice, diskon: x.Discount, dpp: x.TaxBase, dppNilaiLain: x.OtherTaxBase, ppn: x.VAT })),
      };
      done++; show(`Membaca detail faktur ${done}/${rows.length}…`);
    };
    await Promise.all(Array.from({ length: Math.min(4, rows.length) }, async () => { while (idx < rows.length) { const k = idx++; await one(k); await new Promise(r => setTimeout(r, 150)); } }));

    const filled = out.filter(Boolean);
    if (!filled.length) throw new Error(`Semua ${rows.length} faktur kosong atau formatnya tidak terbaca.`);
    out.length = 0; out.push(...filled);
    const json = JSON.stringify({ extractedAt: new Date().toISOString(), source: "bookmarklet v" + VER, invoices: out, dilewati: skipped });
    const noTin = out.filter(x => !x.alamatTerdaftar.length).length;
    show(`<div><b>${out.length}</b> faktur terbaca (${esc(rangeLabel)}${pilihan ? `; ${pilihan}` : ""}${range.mode === "tanggal" ? `; ${totalTgl} di tanggal itu` : ""}).${noTin ? ` <span style="color:rgb(242,181,68)">${noTin} tanpa data alamat terdaftar.</span>` : ""}</div>${skipped.length ? `<div style="color:rgb(242,181,68);font-size:12.5px;margin-top:4px">${skipped.length} faktur kosong dilewati (draft belum diisi): ${skipped.slice(0, 6).join(", ")}${skipped.length > 6 ? "…" : ""}</div>` : ""}<div style="opacity:.75;font-size:12.5px;margin-top:4px">Salin, lalu tempel di Taxly → Cek Coretax.</div>`
      + btn("txly-s", "Salin JSON", "rgb(242,181,68)") + btn("txly-d", "Download", "rgb(159,216,203)") + btn("txly-c", "Tutup", "rgb(221,221,221)"));
    document.getElementById("txly-s").onclick = async (e) => {
      try { await navigator.clipboard.writeText(json); e.target.textContent = "Tersalin ✓"; }
      catch (_) { const ta = document.createElement("textarea"); ta.value = json; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); e.target.textContent = "Tersalin ✓"; }
    };
    document.getElementById("txly-d").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([json], { type: "application/json" })); a.download = `coretax_${new Date().toISOString().slice(0, 10)}.json`; a.click(); };
    document.getElementById("txly-c").onclick = () => box.remove();
  } catch (e) {
    fail((e.message || String(e)) + "<br><span style='opacity:.75;font-size:12.5px'>Kalau terus gagal, format Coretax mungkin berubah — pakai prompt Claude di Taxly.</span>");
  }
})();
