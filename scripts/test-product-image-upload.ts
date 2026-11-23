import {
  LocalStorageProvider,
  generateProductImageKey,
  isAllowedMimeType,
  getExtensionFromMime,
  MAX_IMAGE_SIZE_BYTES,
  ALLOWED_IMAGE_MIME_TYPES,
} from "../src/lib/storage";
import fs from "fs/promises";
import path from "path";

async function runProductImageUploadTests() {
  console.log("=================================================");
  console.log("   InstaPilot Product Image Upload & R2 Tests    ");
  console.log("=================================================\n");

  let passed = 0;
  let total = 0;

  function assert(condition: boolean, testName: string) {
    total++;
    if (condition) {
      console.log(`[PASS] ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] ${testName}`);
    }
  }

  const testTempDir = path.join(process.cwd(), "tmp", "test-uploads");
  const storage = new LocalStorageProvider(testTempDir, "https://media.instapilot.io");

  // =========================================================================
  // 1. Format & Size Validation Tests
  // =========================================================================
  console.log("--- 1. Format & Size Validation Tests ---");

  assert(ALLOWED_IMAGE_MIME_TYPES.length === 3, "ALLOWED_IMAGE_MIME_TYPES contains 3 allowed image types");
  assert(isAllowedMimeType("image/jpeg"), "Accepts image/jpeg");
  assert(isAllowedMimeType("image/png"), "Accepts image/png");
  assert(isAllowedMimeType("image/webp"), "Accepts image/webp");
  assert(!isAllowedMimeType("image/gif"), "Rejects image/gif");
  assert(!isAllowedMimeType("application/pdf"), "Rejects non-image PDF");
  assert(!isAllowedMimeType("application/octet-stream"), "Rejects binary blob");

  assert(getExtensionFromMime("image/jpeg") === "jpg", "Maps image/jpeg to .jpg");
  assert(getExtensionFromMime("image/png") === "png", "Maps image/png to .png");
  assert(getExtensionFromMime("image/webp") === "webp", "Maps image/webp to .webp");

  assert(MAX_IMAGE_SIZE_BYTES === 5 * 1024 * 1024, "Configured 5MB maximum file upload size limit");

  // =========================================================================
  // 2. Safe Unique Key Generation (Tenant & Product Isolation)
  // =========================================================================
  console.log("\n--- 2. Key Generation & Tenant Scoping ---");

  const tenantA = "ten_alice_aaa";
  const tenantB = "ten_bob_bbb";
  const prodId = "prod_kurti_101";

  const key1 = generateProductImageKey(tenantA, prodId, "webp");
  const key2 = generateProductImageKey(tenantA, prodId, "webp");
  const keyB = generateProductImageKey(tenantB, prodId, "jpg");

  assert(key1.startsWith(`tenants/${tenantA}/products/${prodId}/`), "Key scoped to tenant and product");
  assert(key1.endsWith(".webp"), "Key includes correct file extension");
  assert(key1 !== key2, "Keys are collision-free (UUID)");
  assert(keyB.startsWith(`tenants/${tenantB}/`), "Tenant B key isolated to Tenant B prefix");

  // =========================================================================
  // 3. Storage Upload & Public URL Resolution
  // =========================================================================
  console.log("\n--- 3. Upload & Public URL Resolution ---");

  // Mock JPEG Buffer (header)
  const fakeImageBuffer = Buffer.from("fake-jpeg-image-bytes-header-content");
  const uploadResult = await storage.upload(key1, fakeImageBuffer, "image/webp");

  assert(uploadResult.key === key1, "Upload returned correct storage key");
  assert(
    uploadResult.publicUrl === `https://media.instapilot.io/${key1}`,
    "Generated correct public CDN URL"
  );

  // Verify file exists on storage
  const fileExistsOnDisk = await fs
    .stat(path.join(testTempDir, key1))
    .then(() => true)
    .catch(() => false);
  assert(fileExistsOnDisk, "Uploaded object physically stored in storage target");

  // =========================================================================
  // 4. Multiple Image Uploads & Metadata State
  // =========================================================================
  console.log("\n--- 4. Multiple Images & Metadata State ---");

  interface StoredImageRecord {
    id: string;
    tenantId: string;
    productId: string;
    variantId: string | null;
    imageUrl: string;
    storageKey: string;
    altText: string | null;
    displayOrder: number;
    isPrimary: boolean;
  }

  const imagesStore: StoredImageRecord[] = [];

  function addImage(
    tenantId: string,
    productId: string,
    key: string,
    url: string,
    isPrimary: boolean,
    variantId: string | null = null
  ) {
    if (isPrimary) {
      imagesStore.forEach((img) => {
        if (img.productId === productId && img.tenantId === tenantId) {
          img.isPrimary = false;
        }
      });
    }

    const newRecord: StoredImageRecord = {
      id: `img_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      tenantId,
      productId,
      variantId,
      imageUrl: url,
      storageKey: key,
      altText: "Front angle product shot",
      displayOrder: imagesStore.filter((i) => i.productId === productId).length,
      isPrimary: isPrimary || imagesStore.length === 0,
    };

    imagesStore.push(newRecord);
    return newRecord;
  }

  const img1 = addImage(tenantA, prodId, key1, uploadResult.publicUrl, true);
  assert(img1.isPrimary === true, "First uploaded image is primary");
  assert(img1.displayOrder === 0, "First image has displayOrder 0");

  const keySecond = generateProductImageKey(tenantA, prodId, "jpg");
  const upload2 = await storage.upload(keySecond, Buffer.from("image2-bytes"), "image/jpeg");
  const img2 = addImage(tenantA, prodId, keySecond, upload2.publicUrl, false);

  assert(imagesStore.length === 2, "Uploaded multiple product images (2 images)");
  assert(img2.isPrimary === false, "Second image is not primary");
  assert(img2.displayOrder === 1, "Second image has displayOrder 1");

  // =========================================================================
  // 5. Set Primary Product Image
  // =========================================================================
  console.log("\n--- 5. Set Primary Product Image ---");

  function setPrimary(tenantId: string, productId: string, targetId: string) {
    imagesStore.forEach((img) => {
      if (img.productId === productId && img.tenantId === tenantId) {
        img.isPrimary = img.id === targetId;
      }
    });
  }

  setPrimary(tenantA, prodId, img2.id);
  assert(img2.isPrimary === true, "Designated second image as primary");
  assert(img1.isPrimary === false, "Prior primary image unset automatically");

  // =========================================================================
  // 6. Reordering Images
  // =========================================================================
  console.log("\n--- 6. Image Reordering ---");

  function reorder(tenantId: string, productId: string, orders: Array<{ id: string; displayOrder: number }>) {
    orders.forEach((o) => {
      const target = imagesStore.find((i) => i.id === o.id && i.tenantId === tenantId && i.productId === productId);
      if (target) {
        target.displayOrder = o.displayOrder;
      }
    });
  }

  reorder(tenantA, prodId, [
    { id: img2.id, displayOrder: 0 },
    { id: img1.id, displayOrder: 1 },
  ]);

  assert(img2.displayOrder === 0, "Image 2 reordered to position 0");
  assert(img1.displayOrder === 1, "Image 1 reordered to position 1");

  // =========================================================================
  // 7. Image Replacement (Storage + DB Record)
  // =========================================================================
  console.log("\n--- 7. Image Replacement ---");

  async function replaceImage(tenantId: string, imageId: string, newBuffer: Buffer, newMime: string) {
    const target = imagesStore.find((i) => i.id === imageId && i.tenantId === tenantId);
    if (!target) throw new Error("Image not found");

    // 1. Delete old storage key
    await storage.delete(target.storageKey);

    // 2. Upload new storage key
    const newKey = generateProductImageKey(tenantId, target.productId, getExtensionFromMime(newMime as never));
    const result = await storage.upload(newKey, newBuffer, newMime);

    // 3. Update DB record
    target.storageKey = newKey;
    target.imageUrl = result.publicUrl;
    return target;
  }

  const oldStorageKey = img1.storageKey;
  const replacedImg = await replaceImage(tenantA, img1.id, Buffer.from("new-replacement-bytes"), "image/webp");

  assert(replacedImg.storageKey !== oldStorageKey, "Replaced image received new storage key");
  const oldKeyStillExists = await fs.stat(path.join(testTempDir, oldStorageKey)).then(() => true).catch(() => false);
  assert(!oldKeyStillExists, "Old replaced storage object deleted from storage");

  // =========================================================================
  // 8. Optional Variant-Specific Image Association
  // =========================================================================
  console.log("\n--- 8. Variant-Specific Image Association ---");

  const variantRedId = "var_kurti_red";
  const keyVariant = generateProductImageKey(tenantA, prodId, "jpg");
  const uploadVariant = await storage.upload(keyVariant, Buffer.from("red-kurti-shot"), "image/jpeg");
  const imgVariant = addImage(tenantA, prodId, keyVariant, uploadVariant.publicUrl, false, variantRedId);

  assert(imgVariant.variantId === variantRedId, "Image linked specifically to variant 'var_kurti_red'");

  // =========================================================================
  // 9. Safe Deletion & Cross-Tenant Boundary Protection
  // =========================================================================
  console.log("\n--- 9. Safe Deletion & Cross-Tenant Protection ---");

  async function deleteImage(callerTenantId: string, imageId: string) {
    const targetIdx = imagesStore.findIndex((i) => i.id === imageId && i.tenantId === callerTenantId);
    if (targetIdx === -1) {
      throw new Error("404: Image not found in workspace");
    }

    const [deleted] = imagesStore.splice(targetIdx, 1);
    await storage.delete(deleted.storageKey);
    return true;
  }

  // Cross-tenant deletion attempt: Tenant B tries to delete Tenant A's image
  let crossTenantBlocked = false;
  try {
    await deleteImage(tenantB, img2.id);
  } catch {
    crossTenantBlocked = true;
  }
  assert(crossTenantBlocked, "Tenant B blocked from deleting Tenant A's image");

  // Authorized deletion
  const keyToDelete = img2.storageKey;
  const deleteSuccess = await deleteImage(tenantA, img2.id);
  assert(deleteSuccess, "Tenant A successfully deletes own image");
  const fileDeleted = await fs.stat(path.join(testTempDir, keyToDelete)).then(() => true).catch(() => false);
  assert(!fileDeleted, "Deleted object removed from storage");

  // Cleanup test directory
  await fs.rm(testTempDir, { recursive: true, force: true }).catch(() => {});

  console.log("\n=================================================");
  console.log(`Results: ${passed}/${total} image storage tests passed (${Math.round((passed / total) * 100)}%)`);
  console.log("=================================================\n");

  if (passed !== total) {
    process.exit(1);
  }
}

runProductImageUploadTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
