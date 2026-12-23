/* Which names may be counted. Generated from webapp/unsuitable.py of GoreeCloud Search:
   change it there first. Both sides check, so that such names are not even sent. */
const UNSUITABLE = new Set([
  "23andme", "aetna", "aliexpress", "ally", "amazon", "americanexpress", "amex", "anthem",
  "anthropic", "apple", "archive", "bankofamerica", "bcbs", "bestbuy", "betterhelp", "bing",
  "bumble", "capitalone", "cash", "cashapp", "chase", "chatgpt", "chaturbate", "chime", "cigna",
  "citi", "citibank", "claude", "coinbase", "costco", "craigslist", "creditkarma", "cvs",
  "discord", "discover", "disneyplus", "dropbox", "duckduckgo", "ebay", "equifax", "etsy",
  "experian", "facebook", "fastmail", "fidelity", "github", "gitlab", "gmail", "goodrx",
  "google", "grindr", "healthcare", "hinge", "homedepot", "hrblock", "hulu", "humana", "icloud",
  "instagram", "intuit", "irs", "kaiserpermanente", "labcorp", "linkedin", "live", "lowes",
  "match", "mayoclinic", "medicare", "messenger", "microsoft", "microsoftonline", "mozilla",
  "mychart", "navyfederal", "netflix", "notion", "office", "okcupid", "onlyfans", "openai",
  "outlook", "paypal", "pinterest", "plannedparenthood", "pnc", "pornhub", "primevideo",
  "proton", "questdiagnostics", "reddit", "redtube", "robinhood", "schwab", "sharepoint",
  "shein", "slack", "snapchat", "spotify", "ssa", "startpage", "stripchat", "target", "telegram",
  "temu", "threads", "tiktok", "tinder", "transunion", "truist", "tumblr", "turbotax", "twitch",
  "twitter", "uhc", "usaa", "usbank", "vanguard", "venmo", "vimeo", "walgreens", "walmart",
  "wayfair", "webmd", "wellsfargo", "whatsapp", "wikipedia", "x", "xhamster", "xnxx", "xvideos",
  "yahoo", "youporn", "youtube", "zellepay", "zocdoc", "zoom"
]);
const ENDINGS = new Set([
  "adult", "bank", "casino", "clinic", "creditcard", "dating", "dental", "dentist", "doctor",
  "health", "healthcare", "hospital", "insurance", "loan", "loans", "mortgage", "pharmacy",
  "porn", "sex", "sexy", "shop", "shopping", "store", "tax", "xxx"
]);
const WORDS = new Set([
  "account", "accounts", "auth", "bet", "cart", "checkout", "dating", "divorce", "id",
  "identity", "login", "mail", "my", "pay", "payment", "payments", "portal", "secure", "sex",
  "sexy", "shop", "shopping", "signin", "sso", "store", "tax", "taxes"
]);
const PARTS = /bank|casino|clinic|credit|dental|dentist|doctor|escort|health|hospital|insur|loan|medic|mortgage|mychart|patient|payroll|pharma|porn|rehab|therap|webmail|xxx/;
const SECOND_LEVEL = new Set(["ac", "co", "com", "edu", "gov", "net", "org"]);
const LOCAL = new Set(["arpa", "home", "internal", "invalid", "lan", "local", "localhost", "onion", "test"]);

/** "example.org" for "news.example.org", and "example.co.uk". */
export function owner(host) {
  const labels = host.split(".");
  const shared = labels.length >= 3 && labels.at(-1).length === 2 && SECOND_LEVEL.has(labels.at(-2));
  return labels.slice(shared ? -3 : -2).join(".");
}

/** The name to count for a host, or null if it must not be. `own` is the host of Search. */
export function siteName(host, own) {
  const name = host.toLowerCase().replace(/^www\./, "");
  const labels = name.split(".");
  if (!/^[a-z0-9_-]+(\.[a-z0-9_-]+)*\.([a-z]{2,63}|xn--[a-z0-9-]+)$/.test(name)) return null;
  if (LOCAL.has(labels.at(-1)) || owner(name) === owner(own)) return null;
  if (ENDINGS.has(labels.at(-1)) || PARTS.test(name)) return null;
  if (UNSUITABLE.has(owner(name).split(".")[0])) return null;
  if (labels.slice(0, -1).join(".").split(/[.-]/).some((word) => WORDS.has(word))) return null;
  return name;
}
