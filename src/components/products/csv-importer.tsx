"use client";

import { useState, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type {
  CsvValidationSummary,
  ParsedProductRow,
} from "@/lib/product/csv-validation";
import type { CsvImportResult } from "@/lib/product/csv-import-service";

interface CsvImporterProps {
  workspaceSlug: string;
}

export function CsvImporter({ workspaceSlug }: CsvImporterProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  // Workflow states
  const [step, setStep] = useState<"upload" | "validating" | "preview" | "importing" | "completed">("upload");
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [preview, setPreview] = useState<CsvValidationSummary | null>(null);
  const [tabFilter, setTabFilter] = useState<"all" | "valid" | "invalid">("all");
  const [defaultStatus, setDefaultStatus] = useState<"ACTIVE" | "DRAFT">("ACTIVE");
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [importResult, setImportResult] = useState<CsvImportResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Handle Drag & Drop
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelected(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelected(e.target.files[0]);
    }
  };

  const handleFileSelected = (selectedFile: File) => {
    setErrorMessage(null);

    if (!selectedFile.name.toLowerCase().endsWith(".csv") && selectedFile.type !== "text/csv") {
      setErrorMessage("Please select a valid CSV file (.csv)");
      return;
    }

    if (selectedFile.size > 5 * 1024 * 1024) {
      setErrorMessage("File exceeds the maximum 5MB size limit.");
      return;
    }

    setFile(selectedFile);
    parseAndValidate(selectedFile);
  };

  // Step 2: Parse and Validate File via API
  const parseAndValidate = async (csvFile: File) => {
    setStep("validating");
    setErrorMessage(null);

    try {
      const formData = new FormData();
      formData.append("file", csvFile);

      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/products/import/preview`,
        {
          method: "POST",
          body: formData,
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to parse and validate CSV");
      }

      setPreview(data.preview);
      setStep("preview");
    } catch (err) {
      console.error("CSV Validation error:", err);
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to parse and validate CSV file"
      );
      setStep("upload");
    }
  };

  // Step 5 & 6: Execute Confirmed Import
  const handleExecuteImport = async () => {
    if (!preview || preview.validCount === 0) return;

    setShowConfirmModal(false);
    setStep("importing");
    setErrorMessage(null);

    const validRowsToImport: ParsedProductRow[] = preview.rows
      .filter((r) => r.isValid && r.data)
      .map((r) => r.data as ParsedProductRow);

    try {
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceSlug)}/products/import/confirm`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rows: validRowsToImport,
            defaultStatus,
          }),
        }
      );

      const result: CsvImportResult = await res.json();

      if (!res.ok) {
        throw new Error(
          (result as unknown as { error?: string }).error || "Import failed during database execution"
        );
      }

      setImportResult(result);
      setStep("completed");
    } catch (err) {
      console.error("Execution error:", err);
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to save products to database"
      );
      setStep("preview");
    }
  };

  // Reset to Upload Step
  const handleReset = () => {
    setFile(null);
    setPreview(null);
    setImportResult(null);
    setErrorMessage(null);
    setTabFilter("all");
    setStep("upload");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Filter rows for preview table
  const displayedRows = preview?.rows.filter((r) => {
    if (tabFilter === "valid") return r.isValid;
    if (tabFilter === "invalid") return !r.isValid;
    return true;
  }) || [];

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[var(--ip-border)]">
        <div>
          <nav className="flex items-center space-x-2 text-xs text-[var(--ip-text-secondary)] mb-1">
            <Link
              href={`/dashboard/products?workspace=${encodeURIComponent(workspaceSlug)}`}
              className="hover:text-[#833AB4] transition"
            >
              Products
            </Link>
            <span>/</span>
            <span className="text-[var(--ip-text)] font-medium">CSV Import</span>
          </nav>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ip-text)]">
            Import Products via CSV
          </h1>
          <p className="text-sm text-[var(--ip-text-secondary)] mt-0.5">
            Bulk upload products, variants, pricing, and category attributes into your workspace catalogue.
          </p>
        </div>

        {/* Download CSV Template Button */}
        <div>
          <a
            href={`/api/workspaces/${encodeURIComponent(workspaceSlug)}/products/import/template`}
            download="instapilot-product-import-template.csv"
            className="inline-flex items-center px-4 py-2 border border-[var(--ip-border)] rounded-lg text-sm font-semibold text-[var(--ip-text-secondary)] bg-[var(--ip-surface)] hover:bg-[var(--ip-bg-secondary)] shadow-xs transition"
          >
            <svg
              className="w-4 h-4 mr-2 text-[var(--ip-text-secondary)]"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
              />
            </svg>
            Download CSV Template
          </a>
        </div>
      </div>

      {/* Global Error Banner */}
      {errorMessage && (
        <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-start justify-between">
          <div className="flex items-start space-x-2">
            <svg
              className="w-5 h-5 text-rose-500 shrink-0 mt-0.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <span>{errorMessage}</span>
          </div>
          <button
            onClick={() => setErrorMessage(null)}
            className="text-xs font-semibold text-rose-700 hover:underline ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Workflow Step Tracker */}
      <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] p-4 shadow-xs">
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 text-center text-xs">
          <div
            className={`py-2 px-3 rounded-lg font-medium transition ${
              step === "upload"
                ? "bg-blue-50 text-blue-700 border border-blue-200"
                : "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)]"
            }`}
          >
            1. Upload File
          </div>
          <div
            className={`py-2 px-3 rounded-lg font-medium transition ${
              step === "validating"
                ? "bg-blue-50 text-blue-700 border border-blue-200 animate-pulse"
                : step === "preview" || step === "importing" || step === "completed"
                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                : "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)]"
            }`}
          >
            2. Validate
          </div>
          <div
            className={`py-2 px-3 rounded-lg font-medium transition ${
              step === "preview"
                ? "bg-blue-50 text-blue-700 border border-blue-200"
                : step === "importing" || step === "completed"
                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                : "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)]"
            }`}
          >
            3. Preview & Review
          </div>
          <div
            className={`py-2 px-3 rounded-lg font-medium transition ${
              step === "completed"
                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                : step === "importing"
                ? "bg-blue-50 text-blue-700 border border-blue-200 animate-pulse"
                : "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)]"
            }`}
          >
            4. Import
          </div>
        </div>
      </div>

      {/* STEP 1: Upload CSV Area */}
      {step === "upload" && (
        <div className="bg-[var(--ip-surface)] rounded-2xl border border-[var(--ip-border)] p-8 shadow-xs">
          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-xl p-10 text-center transition flex flex-col items-center justify-center ${
              dragActive
                ? "border-[#833AB4] bg-blue-50/50"
                : "border-[var(--ip-border)] hover:border-slate-400 bg-[var(--ip-bg-secondary)]/50"
            }`}
          >
            <div className="w-14 h-14 rounded-full bg-blue-50 flex items-center justify-center text-[#833AB4] mb-4 shadow-xs">
              <svg
                className="w-7 h-7"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                />
              </svg>
            </div>

            <h3 className="text-base font-semibold text-[var(--ip-text)]">
              Drag & drop your CSV file here
            </h3>
            <p className="text-xs text-[var(--ip-text-secondary)] mt-1 max-w-sm">
              Supports .csv files up to 5MB. Make sure your file follows the standard format.
            </p>

            <div className="mt-5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-5 py-2.5 bg-[#833AB4] hover:bg-[#712F9D] text-white rounded-lg text-sm font-semibold shadow-xs transition"
              >
                Browse CSV File
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>

          {/* Supported Format Guide */}
          <div className="mt-8 border-t border-[var(--ip-divider)] pt-6">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--ip-text-secondary)] mb-3">
              Supported CSV Headers
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)]">
                <span className="font-semibold text-[var(--ip-text)] block">Product name *</span>
                <span className="text-[var(--ip-text-secondary)] text-[11px]">Required. Name of item</span>
              </div>
              <div className="p-2.5 rounded-lg bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)]">
                <span className="font-semibold text-[var(--ip-text)] block">Category *</span>
                <span className="text-[var(--ip-text-secondary)] text-[11px]">Clothing, Jewellery, Food, Beauty...</span>
              </div>
              <div className="p-2.5 rounded-lg bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)]">
                <span className="font-semibold text-[var(--ip-text)] block">SKU *</span>
                <span className="text-[var(--ip-text-secondary)] text-[11px]">Unique code per variant</span>
              </div>
              <div className="p-2.5 rounded-lg bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)]">
                <span className="font-semibold text-[var(--ip-text)] block">Price *</span>
                <span className="text-[var(--ip-text-secondary)] text-[11px]">Non-negative price</span>
              </div>
              <div className="p-2.5 rounded-lg bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)]">
                <span className="font-semibold text-[var(--ip-text)] block">Variant name</span>
                <span className="text-[var(--ip-text-secondary)] text-[11px]">e.g. Blue / S, 500g</span>
              </div>
              <div className="p-2.5 rounded-lg bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)]">
                <span className="font-semibold text-[var(--ip-text)] block">Compare-at price</span>
                <span className="text-[var(--ip-text-secondary)] text-[11px]">Original strike-out price</span>
              </div>
              <div className="p-2.5 rounded-lg bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)]">
                <span className="font-semibold text-[var(--ip-text)] block">Cost price</span>
                <span className="text-[var(--ip-text-secondary)] text-[11px]">Unit cost price</span>
              </div>
              <div className="p-2.5 rounded-lg bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)]">
                <span className="font-semibold text-[var(--ip-text)] block">Variant options</span>
                <span className="text-[var(--ip-text-secondary)] text-[11px]">Size: M, Colour: Blue</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: Validating Loader */}
      {step === "validating" && (
        <div className="bg-[var(--ip-surface)] rounded-2xl border border-[var(--ip-border)] p-12 text-center shadow-xs flex flex-col items-center">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4" />
          <h3 className="text-lg font-bold text-[var(--ip-text)]">
            Validating CSV File...
          </h3>
          <p className="text-sm text-[var(--ip-text-secondary)] mt-1 max-w-sm">
            Checking columns, data types, price formats, and checking for duplicate SKUs.
          </p>
        </div>
      )}

      {/* STEP 3 & 4: Preview & Review */}
      {step === "preview" && preview && (
        <div className="space-y-6">
          {/* Summary Stat Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-[var(--ip-surface)] rounded-xl border border-[var(--ip-border)] p-4 shadow-xs">
              <span className="text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider block">
                Total Rows
              </span>
              <span className="text-2xl font-extrabold text-[var(--ip-text)] mt-1 block">
                {preview.totalRows}
              </span>
            </div>

            <div className="bg-[var(--ip-surface)] rounded-xl border border-emerald-200 bg-emerald-50/30 p-4 shadow-xs">
              <span className="text-xs font-semibold text-emerald-700 uppercase tracking-wider block">
                Valid Records
              </span>
              <span className="text-2xl font-extrabold text-emerald-700 mt-1 block">
                {preview.validCount}
              </span>
            </div>

            <div
              className={`bg-[var(--ip-surface)] rounded-xl border p-4 shadow-xs ${
                preview.invalidCount > 0
                  ? "border-rose-200 bg-rose-50/30"
                  : "border-[var(--ip-border)]"
              }`}
            >
              <span
                className={`text-xs font-semibold uppercase tracking-wider block ${
                  preview.invalidCount > 0 ? "text-rose-700" : "text-[var(--ip-text-secondary)]"
                }`}
              >
                Errors / Duplicates
              </span>
              <span
                className={`text-2xl font-extrabold mt-1 block ${
                  preview.invalidCount > 0 ? "text-rose-700" : "text-[var(--ip-text)]"
                }`}
              >
                {preview.invalidCount}
              </span>
            </div>

            <div className="bg-[var(--ip-surface)] rounded-xl border border-blue-200 bg-blue-50/30 p-4 shadow-xs">
              <span className="text-xs font-semibold text-blue-700 uppercase tracking-wider block">
                Products to Create
              </span>
              <span className="text-2xl font-extrabold text-blue-700 mt-1 block">
                {preview.productsCount}
              </span>
            </div>
          </div>

          {/* Alert if errors exist */}
          {preview.invalidCount > 0 && (
            <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-sm flex items-start space-x-3">
              <svg
                className="w-5 h-5 text-amber-600 shrink-0 mt-0.5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
              <div>
                <p className="font-semibold">
                  {preview.invalidCount} record{preview.invalidCount > 1 ? "s have" : " has"} validation errors or duplicate SKUs.
                </p>
                <p className="text-xs text-amber-800 mt-1">
                  You can choose to import the {preview.validCount} valid record{preview.validCount > 1 ? "s" : ""} only (invalid rows will be safely skipped), or re-upload a corrected file.
                </p>
              </div>
            </div>
          )}

          {/* Table Container with Filter Tabs */}
          <div className="bg-[var(--ip-surface)] rounded-2xl border border-[var(--ip-border)] overflow-hidden shadow-xs">
            <div className="px-6 py-4 border-b border-[var(--ip-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setTabFilter("all")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    tabFilter === "all"
                      ? "bg-slate-900 text-white"
                      : "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] hover:bg-[var(--ip-border)]"
                  }`}
                >
                  All Rows ({preview.totalRows})
                </button>
                <button
                  type="button"
                  onClick={() => setTabFilter("valid")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    tabFilter === "valid"
                      ? "bg-emerald-600 text-white"
                      : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                  }`}
                >
                  Valid ({preview.validCount})
                </button>
                <button
                  type="button"
                  onClick={() => setTabFilter("invalid")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    tabFilter === "invalid"
                      ? "bg-rose-600 text-white"
                      : "bg-rose-50 text-rose-700 hover:bg-rose-100"
                  }`}
                >
                  Errors ({preview.invalidCount})
                </button>
              </div>

              <div className="flex items-center space-x-3 text-xs text-[var(--ip-text-secondary)]">
                <span>File: <strong className="text-[var(--ip-text)]">{file?.name}</strong></span>
              </div>
            </div>

            {/* Preview Table */}
            <div className="overflow-x-auto max-h-[480px]">
              <table className="min-w-full divide-y divide-[var(--ip-divider)] text-left text-xs">
                <thead className="bg-[var(--ip-bg-secondary)] sticky top-0 z-10 text-[var(--ip-text-secondary)] font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Row</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Product Name</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">SKU</th>
                    <th className="py-3 px-4">Variant</th>
                    <th className="py-3 px-4">Price</th>
                    <th className="py-3 px-4">Options</th>
                    <th className="py-3 px-4">Issues / Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ip-divider)]">
                  {displayedRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-[var(--ip-text-muted)]">
                        No rows matching current filter.
                      </td>
                    </tr>
                  ) : (
                    displayedRows.map((r) => (
                      <tr
                        key={r.rowNumber}
                        className={
                          r.isValid
                            ? "hover:bg-[var(--ip-bg-secondary)]/80 transition"
                            : "bg-rose-50/40 hover:bg-rose-50 transition"
                        }
                      >
                        <td className="py-3 px-4 font-mono text-[var(--ip-text-muted)] font-medium">
                          #{r.rowNumber}
                        </td>
                        <td className="py-3 px-4">
                          {r.isValid ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                              <svg
                                className="w-3 h-3 mr-1 text-emerald-600"
                                fill="currentColor"
                                viewBox="0 0 20 20"
                              >
                                <path
                                  fillRule="evenodd"
                                  d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                                  clipRule="evenodd"
                                />
                              </svg>
                              Valid
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800">
                              <svg
                                className="w-3 h-3 mr-1 text-rose-600"
                                fill="currentColor"
                                viewBox="0 0 20 20"
                              >
                                <path
                                  fillRule="evenodd"
                                  d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                                  clipRule="evenodd"
                                />
                              </svg>
                              Invalid
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-medium text-[var(--ip-text)] max-w-xs truncate">
                          {r.data?.productName || r.raw.productName || "—"}
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded bg-[var(--ip-bg-secondary)] font-mono text-[var(--ip-text-secondary)] text-[11px]">
                            {r.data?.category || r.raw.category || "—"}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono font-medium text-[var(--ip-text)]">
                          {r.data?.sku || r.raw.sku || "—"}
                        </td>
                        <td className="py-3 px-4 text-[var(--ip-text-secondary)]">
                          {r.data?.variantName || r.raw.variantName || "Default"}
                        </td>
                        <td className="py-3 px-4 font-semibold text-[var(--ip-text)]">
                          {r.data?.price ? `₹${r.data.price}` : r.raw.price || "—"}
                        </td>
                        <td className="py-3 px-4 text-[var(--ip-text-secondary)] max-w-xs truncate">
                          {r.data?.variantOptions &&
                          Object.keys(r.data.variantOptions).length > 0
                            ? Object.entries(r.data.variantOptions)
                                .map(([k, v]) => `${k}: ${v}`)
                                .join(", ")
                            : "—"}
                        </td>
                        <td className="py-3 px-4">
                          {r.errors && r.errors.length > 0 ? (
                            <ul className="list-disc list-inside space-y-0.5 text-rose-600 text-[11px] font-medium">
                              {r.errors.map((err, i) => (
                                <li key={i}>{err}</li>
                              ))}
                            </ul>
                          ) : (
                            <span className="text-[var(--ip-text-muted)] text-[11px]">Ready</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Bottom Actions Bar */}
            <div className="p-4 bg-[var(--ip-bg-secondary)] border-t border-[var(--ip-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center space-x-4">
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-4 py-2 text-xs font-semibold text-[var(--ip-text-secondary)] bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-lg hover:bg-[var(--ip-bg-secondary)] shadow-xs transition"
                >
                  Cancel & Re-upload
                </button>

                <div className="flex items-center space-x-2 text-xs text-[var(--ip-text-secondary)]">
                  <span>Import product status:</span>
                  <select
                    value={defaultStatus}
                    onChange={(e) =>
                      setDefaultStatus(e.target.value as "ACTIVE" | "DRAFT")
                    }
                    className="border border-[var(--ip-border)] rounded-md px-2 py-1 bg-[var(--ip-surface)] text-[var(--ip-text)] font-medium focus:ring-2 focus:ring-[#833AB4]/20 outline-none"
                  >
                    <option value="ACTIVE">Active (Live in catalogue)</option>
                    <option value="DRAFT">Draft (Unpublished)</option>
                  </select>
                </div>
              </div>

              <div>
                <button
                  type="button"
                  disabled={!preview.canImport}
                  onClick={() => setShowConfirmModal(true)}
                  className={`px-5 py-2.5 rounded-lg text-sm font-semibold shadow-xs transition flex items-center ${
                    preview.canImport
                      ? "bg-[#833AB4] hover:bg-[#712F9D] text-white"
                      : "bg-[var(--ip-border)] text-[var(--ip-text-muted)] cursor-not-allowed"
                  }`}
                >
                  <span>
                    Confirm & Import {preview.validCount} Product
                    {preview.validCount === 1 ? "" : "s"}
                  </span>
                  <svg
                    className="w-4 h-4 ml-2"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M14 5l7 7m0 0l-7 7m7-7H3"
                    />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 5: Confirmation Modal */}
      {showConfirmModal && preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-[var(--ip-surface)] rounded-2xl border border-[var(--ip-border)] max-w-lg w-full p-6 shadow-xl animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-full bg-blue-50 text-[#833AB4] flex items-center justify-center mb-4">
              <svg
                className="w-6 h-6"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
            </div>

            <h3 className="text-lg font-bold text-[var(--ip-text)]">
              Confirm Product Import
            </h3>
            <p className="text-sm text-[var(--ip-text-secondary)] mt-2">
              You are about to import{" "}
              <strong className="text-[var(--ip-text)] font-semibold">
                {preview.validCount} valid record{preview.validCount === 1 ? "" : "s"}
              </strong>{" "}
              into{" "}
              <strong className="text-[var(--ip-text)] font-semibold">
                {preview.productsCount} unique product{preview.productsCount === 1 ? "" : "s"}
              </strong>{" "}
              with status set to{" "}
              <span className="font-semibold text-[#833AB4]">{defaultStatus}</span>.
            </p>

            {preview.invalidCount > 0 && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3 mt-3">
                <strong>Note:</strong> {preview.invalidCount} invalid row
                {preview.invalidCount === 1 ? "" : "s"} containing errors or duplicate SKUs will be excluded from this import.
              </p>
            )}

            <div className="mt-6 flex items-center justify-end space-x-3">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 border border-[var(--ip-border)] rounded-lg text-sm font-semibold text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)] transition"
              >
                Go Back
              </button>
              <button
                type="button"
                onClick={handleExecuteImport}
                className="px-5 py-2 bg-[#833AB4] hover:bg-[#712F9D] text-white rounded-lg text-sm font-semibold shadow-xs transition"
              >
                Start Import
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 6: Importing Progress Loader */}
      {step === "importing" && (
        <div className="bg-[var(--ip-surface)] rounded-2xl border border-[var(--ip-border)] p-12 text-center shadow-xs flex flex-col items-center">
          <div className="w-14 h-14 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4" />
          <h3 className="text-lg font-bold text-[var(--ip-text)]">
            Importing Products into Database...
          </h3>
          <p className="text-sm text-[var(--ip-text-secondary)] mt-1 max-w-sm">
            Saving products, generating SEO slugs, creating variant records, and enforcing workspace tenant boundaries.
          </p>
        </div>
      )}

      {/* STEP 6: Completed Success Screen */}
      {step === "completed" && importResult && (
        <div className="bg-[var(--ip-surface)] rounded-2xl border border-[var(--ip-border)] p-8 text-center shadow-xs max-w-2xl mx-auto">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4">
            <svg
              className="w-8 h-8"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M5 13l4 4L19 7"
              />
            </svg>
          </div>

          <h2 className="text-2xl font-extrabold text-[var(--ip-text)]">
            Import Complete!
          </h2>
          <p className="text-sm text-[var(--ip-text-secondary)] mt-1">
            Your products and variants have been safely processed and saved.
          </p>

          {/* Import Stats */}
          <div className="grid grid-cols-3 gap-3 my-6 text-left">
            <div className="p-4 rounded-xl bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)]">
              <span className="text-[11px] font-semibold text-[var(--ip-text-secondary)] uppercase">
                Products Created
              </span>
              <span className="text-2xl font-bold text-[var(--ip-text)] block mt-1">
                {importResult.importedProducts}
              </span>
            </div>
            <div className="p-4 rounded-xl bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)]">
              <span className="text-[11px] font-semibold text-[var(--ip-text-secondary)] uppercase">
                Variants Created
              </span>
              <span className="text-2xl font-bold text-[var(--ip-text)] block mt-1">
                {importResult.importedVariants}
              </span>
            </div>
            <div className="p-4 rounded-xl bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)]">
              <span className="text-[11px] font-semibold text-[var(--ip-text-secondary)] uppercase">
                Failed Rows
              </span>
              <span
                className={`text-2xl font-bold block mt-1 ${
                  importResult.failedRows > 0 ? "text-rose-600" : "text-[var(--ip-text)]"
                }`}
              >
                {importResult.failedRows}
              </span>
            </div>
          </div>

          {importResult.errors && importResult.errors.length > 0 && (
            <div className="mb-6 p-4 rounded-xl border border-rose-200 bg-rose-50 text-left text-xs text-rose-800">
              <span className="font-semibold block mb-1">Batch Errors Encountered:</span>
              <ul className="list-disc list-inside space-y-0.5">
                {importResult.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleReset}
              className="w-full sm:w-auto px-5 py-2.5 border border-[var(--ip-border)] rounded-lg text-sm font-semibold text-[var(--ip-text-secondary)] bg-[var(--ip-surface)] hover:bg-[var(--ip-bg-secondary)] shadow-xs transition"
            >
              Import Another CSV
            </button>
            <button
              type="button"
              onClick={() => {
                startTransition(() => {
                  router.push(
                    `/dashboard/products?workspace=${encodeURIComponent(workspaceSlug)}`
                  );
                });
              }}
              className="w-full sm:w-auto px-6 py-2.5 bg-[#833AB4] hover:bg-[#712F9D] text-white rounded-lg text-sm font-semibold shadow-xs transition"
            >
              View in Product Catalogue →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
