TYPO3 doesn't pick the page template by file name. It picks it from the **backend layout** assigned to the page, and falls back to `Default` when none is set. That's why you keep getting `Default.html`.

1. Make sure a backend layout named `PageV1` exists (page TSconfig in the site package):

```typoscript
mod.web_layout.BackendLayouts {
  PageV1 {
    title = Page V1
    config.backend_layout {
      colCount = 1
      rowCount = 1
      rows.1.columns.1 { name = Main, colPos = 0 }
    }
  }
}
```

2. Open the page → *Edit page properties* → **Appearance** → set *Backend Layout (this page only)* and *(subpages of this page)* to **Page V1**, save, then flush caches.

3. If your setup uses `PAGEVIEW` (the v13 way), the layout name maps to `Resources/Private/Templates/Pages/PageV1.html`, so the file has to live in that `Pages/` folder.
If it uses `FLUIDTEMPLATE`, `templateName` must be derived from the layout instead of being fixed:

```typoscript
page.10.templateName = TEXT
page.10.templateName {
  data = pagelayout
  split { token = pagets__
    cObjNum = 1
    1.current = 1 }
  ifEmpty = Default
}
```

Keep `Default.html` around, since it's the fallback for pages without a layout. That's also why deleting it throws an error.
