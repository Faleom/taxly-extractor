# taxly-extractor

Read-only extractor for Coretax DJP (e-Faktur → Pajak Keluaran) used by Taxly.

It only calls `outputinvoice/list`, `outputinvoice/view` and `tinsearch/search`,
follows the filters currently set on the Coretax table (status forced to CREATED),
and shows a panel to copy/download the JSON for Taxly → Cek Coretax.

Bookmarklet (loads a pinned version through jsDelivr, which Coretax's CSP allows):

```
javascript:void(document.head.appendChild(document.createElement('script')).src='https://cdn.jsdelivr.net/gh/Faleom/taxly-extractor@7eb65384ee479e28bafd46dd3714b795c80a4900/taxly-coretax.js')
```

The bookmarklet is pinned to a commit hash, so later pushes to this repo never change what it runs until the bookmark is updated.
