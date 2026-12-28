# Deep links: Sieve and Hosil

Both apps live on the same host as 회차지기 (Hoecha) and use hash routes, so a screen can be
linked, shared and reopened without any server routing.

## Sieve (`/kKk/`)

| URL | Opens |
| --- | --- |
| `#/` | Landing page |
| `#/app` | Workbench |
| `#/app?sample=1` | Workbench with the built-in sample (6,000 orders, 900 customers) loaded and run |
| `#/app?sample=1&sql=<url-encoded SQL>` | Sample loaded, the SQL placed in the editor and run |
| `#/app?sql=<url-encoded SQL>&tab=results\|chart\|profile` | Query prefilled (sample only when `sample=1`) |
| `#/app?sample=1&sql=…&tab=chart` | Same, landing on the Chart tab |

- The **Share** button in the query panel builds this link from the current editor SQL, sample
  state and tab (`navigator.share` when available, clipboard otherwise).
- `manifest.webmanifest` registers `protocol_handlers` for `web+sieve://app?…` and a GET
  `share_target`. Shared links and shared SQL text (`SELECT` / `WITH`) open straight in the workbench.

Example: `https://kmisuk9999-stack.github.io/kKk/#/app?sample=1&sql=SELECT%20region%2C%20COUNT(*)%20AS%20orders%20FROM%20orders%20GROUP%20BY%20region%20ORDER%20BY%20orders%20DESC&tab=chart`

## 호실지기 / Hosil (`/kKk/apps/hosil/`)

| URL | Opens |
| --- | --- |
| `#/units?unit=<unitId>` | That unit's detail dialog (`#/units?building=<buildingId>` filters by building) |
| `#/rent?month=YYYY-MM&lease=<leaseId>` | Rent ledger for that month, the lease row highlighted |
| `#/deadlines?lease=<leaseId>` | Lease-expiry / report screen with the lease highlighted |
| `#/settle?lease=<leaseId>&date=YYYY-MM-DD` | Move-out settlement prefilled |
| `#/report?year=YYYY` | Annual report for that year |

- The share button in the top bar builds the link for the current screen and state.
- `manifest.webmanifest` registers `web+hosil://…` and a GET `share_target`.

## Host root: `/.well-known/`

The host root (`kmisuk9999-stack.github.io`) is served by the other repository,
`kmisuk9999-stack.github.io`, together with `/hoecha/`. The App Links / Universal Links
declarations live there: `.well-known/assetlinks.json` and `.well-known/apple-app-site-association`.
Both are intentionally empty (`[]` / `details: []`) until native app ids exist; the templates
and notes are in `DEEP_LINK_SETUP.md` in that repository.
