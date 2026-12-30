import assert from "node:assert/strict";
import test from "node:test";
import {
  avatarCandidateURLs,
  infraAvatarURL,
  optimizedAvatarURL,
} from "../packages/ui/src/scripts/handle-typeahead.ts";

const DID = "did:plc:ragtjsm2j2vknwkz3zp4oxrd";
const CID = "bafkreiavsw7yv2krrcv6oac7miximpti6a5fi4zcjlxdttvsa42vmvzhb4";
const FULL_AVATAR = `https://cdn.bsky.app/img/avatar/plain/${DID}/${CID}@jpeg`;
const BSKY_THUMB = `https://cdn.bsky.app/img/avatar_thumbnail/plain/${DID}/${CID}`;
const INFRA_THUMB = `https://img.infra.coop/blob/${encodeURIComponent(DID)}/${CID}/p=avatar-sm`;

test("optimizedAvatarURL prefers Bluesky avatar_thumbnail and infraAvatarURL builds co/infra fallback", () => {
  assert.equal(optimizedAvatarURL(DID, FULL_AVATAR), BSKY_THUMB);
  assert.equal(infraAvatarURL(DID, FULL_AVATAR), INFRA_THUMB);
  assert.equal(optimizedAvatarURL(DID, `https://cdn.bsky.app/img/avatar_thumbnail/plain/${DID}/${CID}`), BSKY_THUMB);
});

test("avatarCandidateURLs orders Bluesky WebP thumbnail first, co/infra second, and mascot fallback last", () => {
  assert.deepEqual(avatarCandidateURLs(DID, FULL_AVATAR, "/cammie-favicon.webp"), [
    BSKY_THUMB,
    INFRA_THUMB,
    "/cammie-favicon.webp",
  ]);
});

test("avatarCandidateURLs rejects mismatched DIDs, query strings, and non-HTTPS URLs", () => {
  assert.equal(optimizedAvatarURL("did:plc:other", FULL_AVATAR), null);
  assert.equal(optimizedAvatarURL(DID, `${FULL_AVATAR}?v=1`), null);
  assert.deepEqual(avatarCandidateURLs(DID, "http://cdn.bsky.app/img/avatar/plain/x/y", "/cammie-favicon.webp"), [
    "/cammie-favicon.webp",
  ]);
  assert.deepEqual(avatarCandidateURLs(DID, "javascript:alert(1)", "/cammie-favicon.webp"), [
    "/cammie-favicon.webp",
  ]);
  assert.deepEqual(avatarCandidateURLs(DID, "https://img.example.test/avatar.webp", "/cammie-favicon.webp"), [
    "https://img.example.test/avatar.webp",
    "/cammie-favicon.webp",
  ]);
});
