# Central Media Library — Increment 1

This is an opt-in global public raster asset registry, not a replacement for existing
ProductImageLibrary image sets. The existing collection maps names/aliases to several
images, while MediaAsset stores one immutable binary identity per environment.
Existing product, CMS and customer URLs are unchanged. A picker reuses registered
URLs in the existing product-image-set editor.

## Configuration
Keep existing CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET on
the backend only. Set MEDIA_NAMESPACE=testing in local/testing backend; use production
only with reviewed production credentials and a separate provider environment if
possible. No automatic namespace inference from NODE_ENV. Restart the local testing
backend after setting MEDIA_NAMESPACE; do not save secrets in Git. No external URL
import, SVG, documents, anonymous upload, or non-Super-Admin access in this increment.

## Operation
Super Admin > Website management > Media & Image Library > Central assets.
Select a folder, select/drop static PNG/JPEG/WebP (5 MB max, 24 MP, up to 20 per
client batch; sequential upload); confirm the files contain only public business
photography. Actual upload progress and provider verification status are separate.
A unique database reservation and deterministic provider ID support safe retries
without overwriting. An uncertain provider or CDN result keeps the record pending
and can be retried with identical bytes. Pending assets are not shown as ready.
No automatic deletion of uncertain provider assets. The server checks headers,
dimensions and bounded file structure; Cloudinary must decode the raster and the
original delivery URL must match the source SHA-256 before registration. Images
whose provider changes original bytes are rejected pending manual review.
The registry stores original byte count; cloud provider billing metrics are not
included. Archive does not remove the image from existing users or erase CDN URLs.
Usage inspection checks exact direct product and ProductImageLibrary URLs only;
zero matches is not proof of absence of dependencies. No permanent deletion route.
Restore is explicit and archived duplicates are not reactivated by upload.

## Pending before production release
- Run full customer and independent Super Admin builds and all existing regressions
  on latest Windows checkout; browser smoke test on local testing DB and Cloudinary.
- Validate real upload response and CDN original verification, including retry after
  timeout; diagnose earlier upload failure without printing secrets.
- Add scoped city/store/partner permissions based on actual membership model;
  global-only access is deliberate until that work is validated.
- Extend attachment tracking to categories, menus, prepared products, store profiles,
  subscriptions, offer and CMS references, variants, historical orders and static
  code; immutable replacement versions and complete dependency validation.
- Add provider usage dashboard with cached real usage; never estimate provider
  storage from local metadata. Add explicit pending-asset reconciler and safe
  cleanup with approval, provider backup and immutable external audit record.
- Build reviewed namespace/folder migration manifest, verify every upload, apply
  reference changes and test with rollback. No original files are deleted.
- Private documents belong to a separate private, authorized storage workflow.

## Existing audit
Windows manifest: 84 frontal source image files, 76 distinct public raster
candidates, 4,965,199 candidate bytes, 5,331,113 bytes for all 84 files, 8 local/review, 8 dynamic/embedded hints.
No migration verified from the earlier failed command. GitHub main verified
476f98494f60f86afb6c3e7c687551978ac7aebf; GitHub reported repository size 14,990 KB.
This is not an exact local working-tree or build footprint. Run installer --audit
for current local counts and build folders. No MongoDB data scan was available.
Render metric sample: memory 107,814,910 of 536,870,900 bytes (20.1%); bandwidth
sample 2.027895 MB; no CPU usage sample. This does not identify the 70% quota
warning—obtain the warning email or billing/usage dashboard. No plan upgrade.

## Verification
Run node --test backend/modules/media/tests/*.test.js
then both production builds and full backend regressions. This increment is not
production-certified; actual Cloudinary/MongoDB/browser validation on Windows is
required. No deployment, Git push, database migration, source-image deletion or
pricing changes are performed by installation.
