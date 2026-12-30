// Shared atproto account suggestions for signup and sign-in forms.
interface ActorSuggestion {
  did: string;
  handle: string;
  displayName?: string;
  avatar?: string;
}

interface TypeaheadResponse {
  actors?: ActorSuggestion[];
}

const ENDPOINT =
  "https://typeahead.waow.tech/xrpc/tech.waow.typeahead.searchActors";
const DEBOUNCE_MS = 180;
const MIN_CHARS = 2;
// Layouts publish the active theme's mascot favicon on <html>; the
// fallback keeps the shared script usable without that host markup.
const FALLBACK_AVATAR =
  (typeof document !== "undefined" ? document.documentElement.dataset.cammieFavicon : undefined)
  ?? "/cammie-favicon.webp";
const INFRA_IMAGE_ORIGIN = "https://img.infra.coop";
const BSKY_CDN_HOST = "cdn.bsky.app";
const DID_PATTERN = /^did:(?:plc|web):[A-Za-z0-9._:%-]+$/;
const CID_PATTERN = /^b[a-z2-7]+$/i;

function parseBskyAvatarBlob(did: string, avatar?: string): { did: string; cid: string } | null {
  if (!DID_PATTERN.test(did) || !avatar) return null;

  let source: URL;
  try {
    source = new URL(avatar);
  } catch {
    return null;
  }
  if (source.protocol !== "https:" || source.hostname !== BSKY_CDN_HOST || source.search || source.hash) {
    return null;
  }

  const match = source.pathname.match(
    /^\/img\/avatar(?:_thumbnail)?\/plain\/([^/]+)\/([^/@]+)(?:@[^/]*)?$/,
  );
  if (!match) return null;

  let sourceDID: string;
  let cid: string;
  try {
    sourceDID = decodeURIComponent(match[1]);
    cid = decodeURIComponent(match[2]);
  } catch {
    return null;
  }
  if (sourceDID !== did || !DID_PATTERN.test(sourceDID) || !CID_PATTERN.test(cid)) {
    return null;
  }

  return { did: sourceDID, cid };
}

// Primary thumbnail: Bluesky's WebP avatar_thumbnail preset (~10x smaller and
// served from Bunny edge PoPs without a cold re-encoding miss).
export function optimizedAvatarURL(did: string, avatar?: string): string | null {
  const blob = parseBskyAvatarBlob(did, avatar);
  if (!blob) return null;
  return `https://${BSKY_CDN_HOST}/img/avatar_thumbnail/plain/${blob.did}/${blob.cid}`;
}

// Secondary CDN fallback: co/infra's public AT Protocol image CDN, keyed strictly
// on the actor's validated DID and CID.
export function infraAvatarURL(did: string, avatar?: string): string | null {
  const blob = parseBskyAvatarBlob(did, avatar);
  if (!blob) return null;
  return `${INFRA_IMAGE_ORIGIN}/blob/${encodeURIComponent(blob.did)}/${blob.cid}/p=avatar-sm`;
}

// Ordered list of image URLs to try for a typeahead actor:
// 1. Bluesky WebP thumbnail (`cdn.bsky.app/img/avatar_thumbnail/...`)
// 2. co/infra thumbnail fallback (`img.infra.coop/blob/.../p=avatar-sm`)
// 3. Validated HTTPS original URL (when not a standard Bluesky blob URL)
// 4. Local mascot fallback
export function avatarCandidateURLs(
  did: string,
  avatar?: string,
  fallback: string = FALLBACK_AVATAR,
): string[] {
  const candidates: string[] = [];
  const primary = optimizedAvatarURL(did, avatar);
  const secondary = infraAvatarURL(did, avatar);
  if (primary) candidates.push(primary);
  if (secondary) candidates.push(secondary);
  if (!primary && avatar) {
    try {
      const parsed = new URL(avatar);
      if (parsed.protocol === "https:") candidates.push(parsed.toString());
    } catch {
      // Ignore malformed avatar URLs and fall back to the mascot icon.
    }
  }
  candidates.push(fallback);
  return candidates;
}

function init(form: HTMLFormElement): void {
  if (form.dataset.atmosTypeaheadWired === "true") return;
  const input = form.querySelector<HTMLInputElement>(
    'input[name="identity"], input[name="handle"]',
  );
  if (!input) return;
  form.dataset.atmosTypeaheadWired = "true";

  let wrap = input.closest<HTMLElement>(".atmos-typeahead");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.className = "atmos-typeahead";
    wrap.style.flex = input.style.flex || "1 1 16rem";
    input.parentNode?.insertBefore(wrap, input);
    wrap.appendChild(input);
  }
  const results = document.createElement("div");
  results.className = "atmos-typeahead-results";
  results.setAttribute("role", "listbox");
  results.id = `${input.id || "identity"}-typeahead-results`;
  wrap.appendChild(results);
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", results.id);
  input.setAttribute("aria-expanded", "false");

  let timer: ReturnType<typeof setTimeout> | null = null;
  let controller: AbortController | null = null;
  let version = 0;
  let selectedIndex = -1;
  let currentActors: ActorSuggestion[] = [];

  function close(): void {
    if (timer) clearTimeout(timer);
    controller?.abort();
    version++;
    results.removeAttribute("data-open");
    results.replaceChildren();
    selectedIndex = -1;
    currentActors = [];
    input!.setAttribute("aria-expanded", "false");
    input!.removeAttribute("aria-activedescendant");
  }

  function choose(i: number): void {
    const a = currentActors[i];
    if (!a) return;
    input!.value = a.handle || input!.value;
    close();
    form.requestSubmit();
  }

  function render(actors: ActorSuggestion[]): void {
    currentActors = actors;
    results.replaceChildren();
    if (!actors.length) {
      close();
      return;
    }
    actors.forEach((a, i) => {
      const row = document.createElement("div");
      row.className = "atmos-typeahead-result";
      row.setAttribute("role", "option");
      row.setAttribute("data-index", String(i));
      row.id = `${results.id}-option-${i}`;

      const img = document.createElement("img");
      img.className = "atmos-typeahead-avatar";
      img.alt = "";
      const [firstSrc, ...fallbacks] = avatarCandidateURLs(a.did, a.avatar);
      img.src = firstSrc;
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      img.addEventListener("error", () => {
        const next = fallbacks.shift();
        if (next) img.src = next;
      });
      row.appendChild(img);

      const meta = document.createElement("div");
      meta.className = "atmos-typeahead-meta";
      const disp = document.createElement("span");
      disp.className = "atmos-typeahead-display";
      disp.textContent = a.displayName || a.handle || "";
      const hd = document.createElement("span");
      hd.className = "atmos-typeahead-handle";
      hd.textContent = "@" + (a.handle || "");
      meta.appendChild(disp);
      meta.appendChild(hd);
      row.appendChild(meta);

      row.addEventListener("mousedown", (e) => {
        // mousedown beats blur, so the click registers before the
        // input loses focus and closes the dropdown.
        e.preventDefault();
        choose(i);
      });
      results.appendChild(row);
    });
    results.setAttribute("data-open", "1");
    input!.setAttribute("aria-expanded", "true");
    selectedIndex = -1;
  }

  function highlight(delta: number): void {
    const rows = results.querySelectorAll<HTMLElement>(
      ".atmos-typeahead-result",
    );
    if (!rows.length) return;
    selectedIndex = (selectedIndex + delta + rows.length) % rows.length;
    rows.forEach((r, i) => {
      if (i === selectedIndex) r.setAttribute("aria-selected", "true");
      else r.removeAttribute("aria-selected");
    });
    const sel = rows[selectedIndex];
    if (sel) {
      input!.setAttribute("aria-activedescendant", sel.id);
      sel.scrollIntoView?.({ block: "nearest" });
    }
  }

  function fetchAndRender(q: string): void {
    const current = version;
    controller = new AbortController();
    fetch(`${ENDPOINT}?q=${encodeURIComponent(q)}&limit=8`, {
      method: "GET",
      credentials: "omit",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "X-Client": "comail.at",
      },
    })
      .then((r) => {
        if (!r.ok) throw new Error("typeahead http " + r.status);
        return r.json() as Promise<TypeaheadResponse>;
      })
      .then((data) => {
        if (version !== current || !input!.isConnected) return;
        render(Array.isArray(data.actors) ? data.actors : []);
      })
      .catch(() => {
        /* swallow — typeahead is best-effort */
      });
  }

  input.setAttribute("autocomplete", "off");
  input.addEventListener("input", () => {
    close();
    const q = input.value.trim().replace(/^@/, "");
    if (q.length < MIN_CHARS || q.startsWith("did:")) return;
    timer = setTimeout(() => fetchAndRender(q), DEBOUNCE_MS);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    if (results.getAttribute("data-open") !== "1") return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      highlight(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      highlight(-1);
    } else if (e.key === "Enter" && selectedIndex >= 0) {
      e.preventDefault();
      choose(selectedIndex);
    }
  });
  input.addEventListener("blur", () => {
    // Defer so a click on a row (mousedown -> click) can still register
    // before we clear the dropdown.
    setTimeout(close, 120);
  });
}

export function wireHandleTypeahead(): void {
  document
    .querySelectorAll<HTMLFormElement>("form[data-atmos-typeahead]")
    .forEach(init);
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => wireHandleTypeahead());
  } else {
    wireHandleTypeahead();
  }
}
