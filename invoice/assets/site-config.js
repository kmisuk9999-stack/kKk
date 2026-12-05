/* ---------------------------------------------------------------------------
   Ledger — runtime configuration.

   Empty fields switch the matching element off, so the page never shows a
   button or an ad frame that goes nowhere. Nothing here is required.

   adsense: client (ca-pub-…) and one slot id to show the single ad area
            above the register.
   support: a tip jar or sponsor link, shown in the footer only when set.
   --------------------------------------------------------------------------- */
window.LEDGER_CONFIG = {
  adsense: { client: "", slot: "" },
  support: { url: "", label: "" }
};
