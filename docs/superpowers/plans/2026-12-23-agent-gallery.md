# Agent gallery implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal** — Turn a private batch into reviewed catalog changes and a reproducible release.

**Architecture** — Add a small CLI over existing ingestion and static generation. Separate private storage from public delivery.

**Tech Stack** — Node 22.18+, TypeScript, Astro, Sharp, YAML, Vitest, R2 and Wrangler.

**Spec** — [Decision 0003](../../adr/0003-agent-gallery.md)

## Global constraints

Preserve existing catalog, Saúde, Membrane 3.1.2 and public URLs. Use only synthetic new media and local or fake storage in verification. No deployment.

## Review focus

Check duplicate bytes across names, orientation 6, GPS in text exports, changed inputs after preview and interruption before deployment.

### 1. Safe media
- [ ] Add failing tests for batch duplicates, unsupported files, orientation and private metadata in tests/gallery-media.test.ts. Run npm test.
- [ ] Update inbox-scanner, image-pipeline and catalog. Implement normalizeMaster(buffer) and public metadata filtering. Extend content.config and media-source to resolve verified private masters.
- [ ] Verify tests and commit.

### 2. Private proposals
- [ ] Test plan, preview and apply through scripts/gallery.ts using synthetic temporary repositories. Assert conflicts and changed content block approval.
- [ ] Add versioned proposal parsing, immutable plan digest, private Astro build, explicit approval and local storage. Preserve metadata on replacement and validate Series routes.
- [ ] Verify tests and commit.

### 3. Storage and releases
- [ ] Write failing storage and release tests against an in-memory bucket. Simulate missing objects, interruption, retries and rollback.
- [ ] Connect master hydration and upload to R2. Replace filename cache with verified immutable objects and a release manifest. Limit deploy.yml to trusted main with a secret-free PR build.
- [ ] Verify tests and commit.

### 4. Operator verification
- [ ] Update project skills and inbox instructions with the chat handoff, approval, provisioning and recovery procedures.
- [ ] Run typecheck, tests and build. Smoke test private previews at phone and desktop widths through the homepage and Saúde. Inspect branch diff and open a draft PR only.
