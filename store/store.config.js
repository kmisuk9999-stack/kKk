/* Storefront config — the only file to edit when a listing goes live.
   Paste each Gumroad product URL into `gumroad`. An empty string shows a clean
   "launching shortly" state instead of a dead button; a URL turns it into a
   working checkout link and nothing else on the page needs to change. */
window.STORE_CONFIG = {
  brand: "Halftone Studio",
  currency: "$",
  products: {
    p1: {
      title: "The Local Analyst — SQL & CSV Cleaning Playbook",
      price: 9,
      gumroad: ""            // e.g. "https://halftone.gumroad.com/l/the-local-analyst-sql"
    },
    p2: {
      title: "No Words, All Views — The Non-Verbal Short-Form System",
      price: 12,
      gumroad: ""            // e.g. "https://halftone.gumroad.com/l/no-words-all-views"
    },
    p3: {
      title: "The Link in Bio Ledger — Creator Revenue Tracker",
      price: 7,
      gumroad: ""            // e.g. "https://halftone.gumroad.com/l/link-in-bio-ledger"
    }
  },
  launchNote: "Checkout opens on Gumroad when the listing goes live. The previews on this page are unedited pages from the finished file."
};
