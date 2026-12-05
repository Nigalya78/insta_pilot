"use client";

import { useState, useRef } from "react";
import { type ImageData, type VariantData } from "./product-view-modal";

interface ImageUploaderProps {
  productId?: string;
  workspaceSlug: string;
  existingImages: ImageData[];
  variants?: VariantData[];
  onImagesChange: (images: ImageData[]) => void;
}

interface PendingPreview {
  id: string;
  file: File;
  previewUrl: string;
  status: "idle" | "uploading" | "error" | "done";
  error?: string;
  variantId?: string;
}

const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export function ImageUploader({
  productId,
  workspaceSlug,
  existingImages,
  variants = [],
  onImagesChange,
}: ImageUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [replacingImageId, setReplacingImageId] = useState<string | null>(null);

  const [pendingUploads, setPendingUploads] = useState<PendingPreview[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  // File Validation
  const validateFile = (file: File): string | null => {
    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return `Invalid format (${file.type || "unknown"}). Only JPEG, PNG, and WebP are supported.`;
    }
    if (file.size > MAX_SIZE_BYTES) {
      return `File "${file.name}" is too large (${(file.size / (1024 * 1024)).toFixed(1)}MB). Limit is 5MB.`;
    }
    return null;
  };

  // Add Files to Pending Previews
  const handleFilesSelected = (files: FileList | File[]) => {
    setGlobalError(null);
    const newPending: PendingPreview[] = [];

    Array.from(files).forEach((file) => {
      const error = validateFile(file);
      if (error) {
        setGlobalError(error);
        return;
      }

      newPending.push({
        id: `pending_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        status: "idle",
      });
    });

    setPendingUploads((prev) => [...prev, ...newPending]);
  };

  // Remove a Pending Preview before uploading
  const removePending = (id: string) => {
    setPendingUploads((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  // Upload All Pending Files
  const handleUploadAllPending = async () => {
    if (!productId || pendingUploads.length === 0) return;

    setIsProcessing(true);
    setGlobalError(null);

    const uploadedNewImages: ImageData[] = [];

    for (let i = 0; i < pendingUploads.length; i++) {
      const item = pendingUploads[i];
      if (item.status === "done") continue;

      setPendingUploads((prev) =>
        prev.map((p) => (p.id === item.id ? { ...p, status: "uploading" } : p))
      );

      try {
        const formData = new FormData();
        formData.append("file", item.file);
        if (item.variantId) {
          formData.append("variantId", item.variantId);
        }
        if (existingImages.length === 0 && uploadedNewImages.length === 0) {
          formData.append("isPrimary", "true");
        }

        const res = await fetch(
          `/api/workspaces/${encodeURIComponent(workspaceSlug)}/products/${encodeURIComponent(
            productId
          )}/images/upload`,
          {
            method: "POST",
            body: formData,
          }
        );

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || "Upload failed");
        }

        const data = await res.json();
        const createdImage: ImageData = data.image || data.images?.[0];
        if (createdImage) {
          uploadedNewImages.push(createdImage);
        }

        setPendingUploads((prev) =>
          prev.map((p) => (p.id === item.id ? { ...p, status: "done" } : p))
        );
      } catch (err) {
        console.error("Upload error:", err);
        setPendingUploads((prev) =>
          prev.map((p) =>
            p.id === item.id
              ? {
                  ...p,
                  status: "error",
                  error: err instanceof Error ? err.message : "Upload failed",
                }
              : p
          )
        );
      }
    }

    if (uploadedNewImages.length > 0) {
      onImagesChange([...existingImages, ...uploadedNewImages]);
    }

    // Clean up successful uploads
    setPendingUploads((prev) => prev.filter((p) => p.status !== "done"));
    setIsProcessing(false);
  };

  // Set Primary Image
  const handleSetPrimary = async (imageId: string) => {
    if (!productId) return;

    setIsProcessing(true);
    try {
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/products/${encodeURIComponent(
          productId
        )}/images/${encodeURIComponent(imageId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isPrimary: true }),
        }
      );

      if (!res.ok) throw new Error("Failed to set primary image");

      const updated = existingImages.map((img) => ({
        ...img,
        isPrimary: img.id === imageId,
      }));
      onImagesChange(updated);
    } catch (err) {
      console.error(err);
      setGlobalError("Failed to update primary image.");
    } finally {
      setIsProcessing(false);
    }
  };

  // Delete Image (From Cloudflare R2 & Database)
  const handleDeleteImage = async (imageId: string) => {
    if (!productId) return;

    setIsProcessing(true);
    try {
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/products/${encodeURIComponent(
          productId
        )}/images/${encodeURIComponent(imageId)}`,
        { method: "DELETE" }
      );

      if (!res.ok) throw new Error("Failed to delete image");

      const remaining = existingImages.filter((img) => img.id !== imageId);
      // If the deleted image was primary, designate the first remaining image as primary
      if (existingImages.find((img) => img.id === imageId)?.isPrimary && remaining.length > 0) {
        remaining[0].isPrimary = true;
      }
      onImagesChange(remaining);
    } catch (err) {
      console.error(err);
      setGlobalError("Failed to remove image from storage.");
    } finally {
      setIsProcessing(false);
    }
  };

  // Reorder Images (Move Left/Right)
  const handleShiftOrder = async (index: number, direction: "left" | "right") => {
    const targetIndex = direction === "left" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= existingImages.length || !productId) return;

    const list = [...existingImages];
    const [moved] = list.splice(index, 1);
    list.splice(targetIndex, 0, moved);

    // Re-index display orders
    const orders = list.map((item, idx) => ({ id: item.id, displayOrder: idx }));

    try {
      await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/products/${encodeURIComponent(
          productId
        )}/images/reorder`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orders }),
        }
      );

      onImagesChange(list.map((item, idx) => ({ ...item, displayOrder: idx })));
    } catch (err) {
      console.error("Reorder error:", err);
      setGlobalError("Failed to save image order.");
    }
  };

  // Image Replacement Trigger
  const triggerReplace = (imageId: string) => {
    setReplacingImageId(imageId);
    replaceInputRef.current?.click();
  };

  // Handle Replacement File Selected
  const handleReplacementFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !replacingImageId || !productId) return;

    const error = validateFile(file);
    if (error) {
      setGlobalError(error);
      return;
    }

    setIsProcessing(true);
    setGlobalError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/products/${encodeURIComponent(
          productId
        )}/images/${encodeURIComponent(replacingImageId)}`,
        {
          method: "PATCH",
          body: formData,
        }
      );

      if (!res.ok) throw new Error("Image replacement failed");

      const data = await res.json();
      const updatedImg: ImageData = data.image;

      onImagesChange(
        existingImages.map((img) =>
          img.id === replacingImageId
            ? { ...img, imageUrl: updatedImg.imageUrl, altText: updatedImg.altText }
            : img
        )
      );
    } catch (err) {
      console.error(err);
      setGlobalError("Failed to replace image in Cloudflare R2.");
    } finally {
      setIsProcessing(false);
      setReplacingImageId(null);
      if (replaceInputRef.current) replaceInputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-6">
      {/* Hidden input for single image replacement */}
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleReplacementFile}
        className="hidden"
      />

      {/* Global Error Banner */}
      {globalError && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center justify-between">
          <span>{globalError}</span>
          <button
            type="button"
            onClick={() => setGlobalError(null)}
            className="text-xs font-bold underline ml-2"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files) {
            handleFilesSelected(e.dataTransfer.files);
          }
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-2xl p-6 sm:p-8 text-center cursor-pointer transition ${
          isDragging
            ? "border-[#833AB4] bg-blue-50/50"
            : "border-[var(--ip-border)] hover:border-blue-400 bg-[var(--ip-bg-secondary)]/50 hover:bg-[var(--ip-bg-secondary)]"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            if (e.target.files) handleFilesSelected(e.target.files);
          }}
          className="hidden"
        />

        <div className="w-12 h-12 rounded-xl bg-blue-100 text-[#833AB4] mx-auto flex items-center justify-center mb-3">
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
        </div>

        <h4 className="text-sm font-bold text-[var(--ip-text)]">
          Upload Product Images to Cloudflare R2
        </h4>
        <p className="text-xs text-[var(--ip-text-secondary)] mt-1 max-w-sm mx-auto">
          Drag and drop your images here, or <span className="text-[#833AB4] font-semibold underline">browse files</span>. Supported formats: JPEG, PNG, WebP (up to 5MB each).
        </p>
      </div>

      {/* Pending Uploads Previews (Before uploading to R2) */}
      {pendingUploads.length > 0 && (
        <div className="bg-[var(--ip-surface)] p-4 rounded-xl border border-[var(--ip-border)] shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <h5 className="text-xs font-bold uppercase tracking-wider text-[var(--ip-text-secondary)]">
              Pending Uploads ({pendingUploads.length})
            </h5>
            {productId ? (
              <button
                type="button"
                onClick={handleUploadAllPending}
                disabled={isProcessing}
                className="px-3.5 py-1.5 bg-[#833AB4] text-white text-xs font-semibold rounded-lg hover:bg-[#712F9D] disabled:opacity-50 transition"
              >
                {isProcessing ? "Uploading..." : "Upload to Cloudflare R2"}
              </button>
            ) : (
              <span className="text-[11px] text-amber-700 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200 font-medium">
                Images will be uploaded when product is created
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {pendingUploads.map((item) => (
              <div
                key={item.id}
                className="relative group rounded-xl border border-[var(--ip-border)] overflow-hidden bg-[var(--ip-bg-secondary)]"
              >
                <div className="aspect-square overflow-hidden flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="p-2 text-[10px] space-y-1 bg-[var(--ip-surface)]">
                  <p className="font-semibold text-[var(--ip-text)] truncate">{item.file.name}</p>
                  <p className="text-[var(--ip-text-muted)]">{(item.file.size / 1024).toFixed(0)} KB</p>

                  {/* Optional Variant Link for Pending */}
                  {variants.length > 0 && (
                    <select
                      value={item.variantId || ""}
                      onChange={(e) => {
                        const vId = e.target.value || undefined;
                        setPendingUploads((prev) =>
                          prev.map((p) => (p.id === item.id ? { ...p, variantId: vId } : p))
                        );
                      }}
                      className="w-full text-[10px] bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded px-1 py-0.5"
                    >
                      <option value="">All Variants</option>
                      {variants.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.variantName}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => removePending(item.id)}
                  className="absolute top-1.5 right-1.5 p-1 rounded-full bg-slate-900/70 text-white hover:bg-rose-600 transition"
                  title="Remove"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Existing Uploaded Images Gallery */}
      {existingImages.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h5 className="text-xs font-bold uppercase tracking-wider text-[var(--ip-text-secondary)]">
              Active Product Images ({existingImages.length})
            </h5>
            <span className="text-[11px] text-[var(--ip-text-muted)]">
              Use arrows to reorder • First image is featured
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {existingImages.map((img, idx) => (
              <div
                key={img.id}
                className={`relative rounded-xl border bg-[var(--ip-surface)] overflow-hidden shadow-2xs transition ${
                  img.isPrimary ? "ring-2 ring-[#833AB4]/20 border-[#833AB4]" : "border-[var(--ip-border)]"
                }`}
              >
                {/* Image Display */}
                <div className="aspect-square bg-[var(--ip-bg-secondary)] relative overflow-hidden flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.imageUrl}
                    alt={img.altText || "Product photo"}
                    className="w-full h-full object-cover"
                  />

                  {/* Primary Badge */}
                  {img.isPrimary && (
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#833AB4] text-white shadow-xs">
                      Primary
                    </span>
                  )}
                </div>

                {/* Image Controls */}
                <div className="p-2.5 bg-[var(--ip-surface)] space-y-2 text-xs">
                  {/* Action Buttons: Set Primary, Replace, Delete */}
                  <div className="flex items-center justify-between pt-1">
                    {!img.isPrimary ? (
                      <button
                        type="button"
                        onClick={() => handleSetPrimary(img.id)}
                        disabled={isProcessing}
                        className="text-[10px] font-semibold text-[#833AB4] hover:text-[#712F9D] disabled:opacity-50"
                      >
                        Set as Primary
                      </button>
                    ) : (
                      <span className="text-[10px] font-semibold text-[var(--ip-text-muted)]">
                        Default Cover
                      </span>
                    )}

                    <div className="flex items-center space-x-1">
                      {/* Replace */}
                      <button
                        type="button"
                        onClick={() => triggerReplace(img.id)}
                        disabled={isProcessing}
                        className="p-1 text-[var(--ip-text-muted)] hover:text-[var(--ip-text-secondary)] rounded transition"
                        title="Replace image"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                      </button>

                      {/* Delete */}
                      <button
                        type="button"
                        onClick={() => handleDeleteImage(img.id)}
                        disabled={isProcessing}
                        className="p-1 text-[var(--ip-text-muted)] hover:text-rose-600 rounded transition"
                        title="Delete from R2"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  </div>

                  {/* Reorder Arrows */}
                  <div className="flex items-center justify-between pt-1 border-t border-[var(--ip-divider)]">
                    <span className="text-[10px] text-[var(--ip-text-muted)] font-mono">
                      Order: #{idx + 1}
                    </span>
                    <div className="flex items-center space-x-1">
                      <button
                        type="button"
                        onClick={() => handleShiftOrder(idx, "left")}
                        disabled={idx === 0 || isProcessing}
                        className="p-1 rounded bg-[var(--ip-bg-secondary)] hover:bg-[var(--ip-border)] disabled:opacity-30 disabled:cursor-not-allowed"
                        title="Move left"
                      >
                        <svg className="w-3 h-3 text-[var(--ip-text-secondary)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleShiftOrder(idx, "right")}
                        disabled={idx === existingImages.length - 1 || isProcessing}
                        className="p-1 rounded bg-[var(--ip-bg-secondary)] hover:bg-[var(--ip-border)] disabled:opacity-30 disabled:cursor-not-allowed"
                        title="Move right"
                      >
                        <svg className="w-3 h-3 text-[var(--ip-text-secondary)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

