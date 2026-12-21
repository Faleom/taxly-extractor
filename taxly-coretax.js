(async () => {
  // Taxly Coretax extractor — READ-ONLY: hanya outputinvoice/list, outputinvoice/view, tinsearch/search.
  const VER = "4";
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

  // 0) Pilih tanggal di sini, tidak perlu filter tabel Coretax
  const pad = (n) => String(n).padStart(2, "0");
  const now = new Date(); const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  let last = {}; try { last = JSON.parse(localStorage.getItem("txly-range") || "{}"); } catch (_) {}
  const inp = (id, v) => `<input id="${id}" type="date" value="${v}" style="width:100%;min-height:42px;border-radius:9px;border:0;padding:0 10px;font:15px system-ui;color:rgb(15,58,65);background:rgb(255,255,255)">`;
  show(`<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:4px">
      <label style="font-size:12.5px;opacity:.8">Dari tanggal${inp("txly-d1", last.d1 || todayStr)}</label>
      <label style="font-size:12.5px;opacity:.8">Sampai tanggal${inp("txly-d2", last.d2 || todayStr)}</label></div>
    <label style="display:block;font-size:12.5px;opacity:.8;margin-top:8px">Ambil N faktur terbaru (kosong = semua)<input id="txly-n" type="number" min="1" inputmode="numeric" value="${last.n || ""}" placeholder="semua" style="width:100%;min-height:42px;border-radius:9px;border:0;padding:0 10px;font:15px system-ui;color:rgb(15,58,65);background:rgb(255,255,255)"></label>
    <label style="display:flex;gap:8px;align-items:center;font-size:13px;margin-top:8px;cursor:pointer"><input id="txly-xml" type="checkbox" ${last.xml === false ? "" : "checked"} style="width:18px;height:18px"> Hanya yang di-import lewat XML</label>
    <div style="font-size:12px;opacity:.75;margin-top:6px">Hanya faktur CREATED. Tanggal = tanggal faktur. Terbaru = paling akhir dibuat di Coretax.</div>` + btn("txly-go", "Ambil", "rgb(242,181,68)") + btn("txly-c", "Batal", "rgb(221,221,221)"));
  document.getElementById("txly-c").onclick = () => box.remove();
  const range = await new Promise(res => { document.getElementById("txly-go").onclick = () => res({ d1: document.getElementById("txly-d1").value, d2: document.getElementById("txly-d2").value, n: Math.max(0, parseInt(document.getElementById("txly-n").value, 10) || 0), xml: document.getElementById("txly-xml").checked }); });
  if (!range.d1 || !range.d2) return fail("Isi kedua tanggal dulu.");
  if (range.d1 > range.d2) [range.d1, range.d2] = [range.d2, range.d1];
  try { localStorage.setItem("txly-range", JSON.stringify(range)); } catch (_) {}
  const fmtD = (d) => d.split("-").reverse().join("/");
  const rangeLabel = range.d1 === range.d2 ? fmtD(range.d1) : `${fmtD(range.d1)} – ${fmtD(range.d2)}`;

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

  try {
    // 2) Daftar faktur CREATED pada tanggal yang dipilih. Ambil per masa (bulan) lalu saring per tanggal di sini.
    show(`Membaca faktur CREATED ${rangeLabel}…`);
    const months = [];
    for (let y = +range.d1.slice(0, 4), m = +range.d1.slice(5, 7); y * 12 + m <= +range.d2.slice(0, 4) * 12 + +range.d2.slice(5, 7); m === 12 ? (y++, m = 1) : m++) months.push([y, m]);
    const statusF = { PropertyName: "TaxInvoiceStatus", Value: ["CREATED"], MatchMode: "contains", CaseSensitive: true, AsString: false };
    const fetchAll = async (filters) => {
      const out = [], seen = new Set();
      for (let page = 0; page < 80; page++) {
        const j = await post("outputinvoice/list", { SellerTaxpayerAggregateIdentifier: TP, First: page * 50, Rows: 50, SortField: "", SortOrder: 1, Filters: [...filters, statusF], LanguageId: "en-US", TaxpayerAggregateIdentifier: TP });
        const d = j?.Payload?.Data;
        if (!Array.isArray(d)) throw new Error("Format daftar faktur berubah.");
        const good = d.filter(x => x && x.RecordId && !seen.has(x.RecordId));
        good.forEach(x => { seen.add(x.RecordId); out.push(x); });
        show(`Membaca faktur CREATED ${rangeLabel}… (${out.length} dibaca)`);
        if (d.length < 50 || !good.length) break;
      }
      return out;
    };
    const inRange = (x) => { const t = String(x.TaxInvoiceDate || "").slice(0, 10); return t >= range.d1 && t <= range.d2; };
    let all = [];
    for (const [y, m] of months) all.push(...await fetchAll([
      { PropertyName: "TaxInvoicePeriod", Value: "TD.007" + pad(m), MatchMode: "equals", CaseSensitive: true, AsString: false },
      { PropertyName: "TaxInvoiceYear", Value: String(y), MatchMode: "equals", CaseSensitive: true, AsString: false },
    ]));
    let rows = all.filter(inRange);
    // Cadangan: kalau kode masa ternyata beda, ambil semua CREATED lalu saring per tanggal
    if (!rows.length) rows = (await fetchAll([])).filter(inRange);
    if (!rows.length) return fail(`Tidak ada faktur CREATED dengan tanggal ${rangeLabel}.`);
    const totalTgl = rows.length;
    if (range.xml) { rows = rows.filter(x => String(x.InputMethod || "").toUpperCase() === "XML"); if (!rows.length) return fail(`Ada ${totalTgl} faktur CREATED tanggal ${rangeLabel}, tapi tidak ada yang di-import lewat XML. Hilangkan centang "Hanya XML" kalau mau semua.`); }
    rows.sort((a, b) => String(b.CreationDate || "").localeCompare(String(a.CreationDate || "")));
    if (range.n && rows.length > range.n) rows = rows.slice(0, range.n);
    const pilihan = [range.xml ? "hanya XML" : null, range.n ? `${range.n} terbaru` : null].filter(Boolean).join(", ");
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
    show(`<div><b>${out.length}</b> faktur CREATED terbaca (${rangeLabel}${pilihan ? `, ${pilihan}` : ""}; ${totalTgl} di tanggal itu).${noTin ? ` <span style="color:rgb(242,181,68)">${noTin} tanpa data alamat terdaftar.</span>` : ""}</div>${skipped.length ? `<div style="color:rgb(242,181,68);font-size:12.5px;margin-top:4px">${skipped.length} faktur kosong dilewati (draft belum diisi): ${skipped.slice(0, 6).join(", ")}${skipped.length > 6 ? "…" : ""}</div>` : ""}<div style="opacity:.75;font-size:12.5px;margin-top:4px">Salin, lalu tempel di Taxly → Cek Coretax.</div>`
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
