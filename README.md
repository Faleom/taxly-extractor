# taxly-extractor

Read-only extractor for Coretax DJP (e-Faktur → Pajak Keluaran) used by Taxly.

It only calls `outputinvoice/list`, `outputinvoice/view`, `outputinvoice/xml-monitoring` and `tinsearch/search`,
lets you pick one XML upload from Coretax's XML Monitoring (or a date range) in its own panel, and takes only CREATED invoices,
and shows a panel to copy/download the JSON for Taxly → Cek Coretax.

Bookmarklet (loads a pinned version through jsDelivr, which Coretax's CSP allows):

```
javascript:void(document.head.appendChild(document.createElement('script')).src='https://cdn.jsdelivr.net/gh/Faleom/taxly-extractor@main/taxly-coretax.js?t='+Date.now())
```

The bookmarklet loads the latest `main` through jsDelivr, so every device picks up a fix after a push (jsDelivr can cache a branch for up to 12 hours; open https://purge.jsdelivr.net/gh/Faleom/taxly-extractor@main/taxly-coretax.js to refresh it right away).

Empty draft invoices (created but never filled) are skipped and listed in `dilewati` instead of failing the whole run.
