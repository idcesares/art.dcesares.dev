# Agent gallery implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal** — Turn a private batch into reviewed catalog changes and a reproducible release.

**Architecture** — Add a small CLI over existing ingestion and static generation. Separate private storage from public delivery.

**Tech Stack** — Node 24, TypeScript, Astro, Sharp, YAML, Vitest, R2 and Wrangler.

**Spec** — [Decision 0003](../../adr/0003-agent-gallery.md)

## Global constraints

Preserve existing catalog, Saúde, Membrane 3.1.2 and public URLs. Use only synthetic new media and local or fake storage in verification. No deployment.

## Review focus

Check duplicate bytes across names, orientation 6, GPS in text exports, changed inputs after preview and interruption before deployment.

### 1. Safe media
- [x] Add failing tests for batch duplicates, unsupported files, orientation and private metadata in tests/gallery-media.test.ts. Run npm test.
- [x] Update inbox-scanner, image-pipeline and catalog. Implement normalizeMaster(buffer) and public metadata filtering. Extend content.config and media-source to resolve verified private masters.
- [x] Verify tests and commit.

### 2. Private proposals
- [x] Test plan, preview and apply through scripts/gallery.ts using synthetic temporary repositories. Assert conflicts and changed content block approval.
- [x] Add versioned proposal parsing, immutable plan digest, private Astro build, explicit approval and local storage. Preserve metadata on replacement and validate Series routes.
- [x] Verify tests and commit.

### 3. Storage and releases
- [x] Write failing storage and release tests against an in-memory bucket. Simulate missing objects, interruption, retries and rollback.
- [x] Connect master hydration and upload to R2. Replace filename cache with verified immutable objects and a release manifest. Limit deploy.yml to trusted main with a secret-free PR build.
- [x] Verify tests and commit.

### 4. Operator verification
- [x] Update project skills and inbox instructions with the chat handoff, approval, provisioning and recovery procedures.
- [x] Run typecheck, tests and build. Smoke test private previews at phone and desktop widths through the homepage and Saúde. Inspect branch diff and open a draft PR only.

### 5. Native connector handoff
- [x] Synchronize the feature branch with main and confirm the renamed package retains its lockfile commit.
- [x] Add failing CLI and connector tests for approval, wrong bytes, replay, size and receipt boundaries.
- [x] Recompute the approved batch before upload and again before local application. Use a reviewed host adapter to verify actual R2 reads independently. Never import a caller's remote receipt.
- [x] Rehearse with synthetic media in the isolated bucket, document limits, and prepare both branches for verification.

Ruling: The native request ceiling is 4 MiB including encoded bytes and code. Bound the whole batch before any writes and retain S3 for larger lossless masters. Never downsize a Photograph to fit transport.

### 6. Full-size connector masters
- [x] Test canonical manifests, malformed input, interrupted uploads, retries, corrupt and reordered parts, full digest checks and legacy reads.
- [x] Derive fixed-length content keys from the approved normalized PNG. Verify immutable parts before committing the manifest. Share one bounded reader between the agent and protected release.
- [x] Rehearse with synthetic high-entropy media through the real connector and isolated S3 driver. Verify cleanup, update the runbook and prepare both CI branches.

Ruling: A 750,000-byte part fits in a single local tool response when base64 encoded. Use a canonical manifest and retain the existing digest in YAML. Avoid storing any additional image rendition.
