(async () => {
  // Taxly Coretax extractor — READ-ONLY: hanya outputinvoice/list, outputinvoice/view, tinsearch/search.
  const VER = "2";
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

  try {
    // 2) Daftar faktur CREATED (semua halaman)
    // Pakai filter masa & tahun yang sedang dipilih di tabel Coretax, status dipaksa CREATED saja
    // Ikut semua filter yang sedang dipakai di tabel (masa, tahun, tanggal, pembeli, dll.), kecuali status
    const keep = (listBody.Filters || []).filter(f => f.PropertyName !== "TaxInvoiceStatus");
    const masa = keep.map(f => Array.isArray(f.Value) ? f.Value.join(",") : String(f.Value).slice(0, 10)).join(" / ");
    show(`Membaca daftar faktur CREATED${masa ? ` (${masa})` : ""}…`);
    const rows = [], seen = new Set();
    for (let page = 0; page < 60; page++) {
      const j = await post("outputinvoice/list", { SellerTaxpayerAggregateIdentifier: TP, First: page * 50, Rows: 50, SortField: "", SortOrder: 1,
        Filters: [...keep, { PropertyName: "TaxInvoiceStatus", Value: ["CREATED"], MatchMode: "contains", CaseSensitive: true, AsString: false }],
        LanguageId: "en-US", TaxpayerAggregateIdentifier: TP });
      const d = j?.Payload?.Data;
      if (!Array.isArray(d)) throw new Error("Format daftar faktur berubah.");
      const good = d.filter(x => x && x.RecordId && !seen.has(x.RecordId));
      good.forEach(x => { seen.add(x.RecordId); rows.push(x); });
      if (d.length < 50 || !good.length) break;
    }
    if (!rows.length) return fail(`Tidak ada faktur berstatus CREATED${masa ? " di masa yang dipilih" : ""}.`);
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
    show(`<div><b>${out.length}</b> faktur CREATED terbaca${masa ? ` (${masa})` : ""}.${noTin ? ` <span style="color:rgb(242,181,68)">${noTin} tanpa data alamat terdaftar.</span>` : ""}</div>${skipped.length ? `<div style="color:rgb(242,181,68);font-size:12.5px;margin-top:4px">${skipped.length} faktur kosong dilewati (draft belum diisi): ${skipped.slice(0, 6).join(", ")}${skipped.length > 6 ? "…" : ""}</div>` : ""}<div style="opacity:.75;font-size:12.5px;margin-top:4px">Salin, lalu tempel di Taxly → Cek Coretax.</div>`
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
