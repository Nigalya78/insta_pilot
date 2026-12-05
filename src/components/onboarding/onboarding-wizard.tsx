"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BusinessCategory, PolicyType } from "@prisma/client";

export interface ExistingWorkspaceData {
  slug: string;
  name: string;
  category: BusinessCategory;
  profile?: {
    businessName?: string;
    businessDescription?: string | null;
    businessEmail?: string | null;
    businessPhone?: string | null;
    website?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    country?: string;
    pincode?: string | null;
    currency?: string;
    timezone?: string;
    defaultLanguage?: string;
  } | null;
  policies?: Array<{
    policyType: PolicyType;
    content: string;
  }>;
}

interface OnboardingWizardProps {
  existingWorkspace?: ExistingWorkspaceData | null;
}

interface OnboardingData {
  category: BusinessCategory;
  businessName: string;
  businessDescription: string;
  businessEmail: string;
  businessPhone: string;
  website: string;
  address: string;
  city: string;
  state: string;
  country: string;
  pincode: string;
  currency: string;
  timezone: string;
  defaultLanguage: string;
  policies: {
    shipping: string;
    return: string;
    exchange: string;
    cancellation: string;
    payment: string;
  };
}

const CATEGORY_CARDS = [
  {
    type: BusinessCategory.CLOTHING,
    title: "Clothing & Apparel",
    desc: "Kurtis, Sarees, Western wear, Loungewear, Streetwear",
    icon: (
      <svg className="w-7 h-7 sm:w-8 sm:h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
      </svg>
    ),
  },
  {
    type: BusinessCategory.JEWELLERY,
    title: "Jewellery & Accessories",
    desc: "Gold-plated, 925 Silver, Traditional necklaces, Rings, Bracelets",
    icon: (
      <svg className="w-7 h-7 sm:w-8 sm:h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
      </svg>
    ),
  },
  {
    type: BusinessCategory.FOOD,
    title: "Homemade Food & Snacks",
    desc: "Traditional sweets, Savouries, Laddus, Pickles, Healthy bakes",
    icon: (
      <svg className="w-7 h-7 sm:w-8 sm:h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
      </svg>
    ),
  },
  {
    type: BusinessCategory.BEAUTY,
    title: "Beauty & Cosmetics",
    desc: "Organic skincare, Haircare serums, Soaps, Lipcare, Wellness",
    icon: (
      <svg className="w-7 h-7 sm:w-8 sm:h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
      </svg>
    ),
  },
  {
    type: BusinessCategory.OTHER,
    title: "Other Businesses",
    desc: "Handmade crafts, Home decor, Gifts, Custom items, Art",
    icon: (
      <svg className="w-7 h-7 sm:w-8 sm:h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
      </svg>
    ),
  },
];

const STEP_TITLES = [
  "Welcome",
  "Category",
  "Business Details",
  "Preferences",
  "Policies",
  "Review & Complete",
];

export function OnboardingWizard({ existingWorkspace }: OnboardingWizardProps) {
  const router = useRouter();
  // Start at step 2 if resuming an incomplete workspace
  const [currentStep, setCurrentStep] = useState(existingWorkspace ? 2 : 1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Extract policy helper
  const getPolicyContent = (type: PolicyType, fallback: string) => {
    const found = existingWorkspace?.policies?.find((p) => p.policyType === type);
    return found ? found.content : fallback;
  };

  const [formData, setFormData] = useState<OnboardingData>({
    category: existingWorkspace?.category ?? BusinessCategory.CLOTHING,
    businessName: existingWorkspace?.profile?.businessName || existingWorkspace?.name || "",
    businessDescription: existingWorkspace?.profile?.businessDescription || "",
    businessEmail: existingWorkspace?.profile?.businessEmail || "",
    businessPhone: existingWorkspace?.profile?.businessPhone || "",
    website: existingWorkspace?.profile?.website || "",
    address: existingWorkspace?.profile?.address || "",
    city: existingWorkspace?.profile?.city || "",
    state: existingWorkspace?.profile?.state || "",
    country: existingWorkspace?.profile?.country || "IN",
    pincode: existingWorkspace?.profile?.pincode || "",
    currency: existingWorkspace?.profile?.currency || "INR",
    timezone: existingWorkspace?.profile?.timezone || "Asia/Kolkata",
    defaultLanguage: existingWorkspace?.profile?.defaultLanguage || "en",
    policies: {
      shipping: getPolicyContent(
        PolicyType.SHIPPING,
        "Standard delivery across India within 3-5 business days via reputed courier partners."
      ),
      return: getPolicyContent(
        PolicyType.RETURN,
        "Returns accepted within 7 days of delivery for defective or damaged items with unboxing video."
      ),
      exchange: getPolicyContent(
        PolicyType.EXCHANGE,
        "Size exchanges supported within 5 days of receipt subject to stock availability."
      ),
      cancellation: getPolicyContent(
        PolicyType.CANCELLATION,
        "Orders can be cancelled within 12 hours of placement before dispatch."
      ),
      payment: getPolicyContent(
        PolicyType.PAYMENT,
        "UPI, Bank Transfer, and Google Pay accepted. Proof of payment verified before order confirmation."
      ),
    },
  });

  const validateCurrentStep = (): boolean => {
    setError(null);
    if (currentStep === 2) {
      if (!formData.category) {
        setError("Please select a business category.");
        return false;
      }
    }
    if (currentStep === 3) {
      if (!formData.businessName.trim() || formData.businessName.trim().length < 2) {
        setError("Business name is required (minimum 2 characters).");
        return false;
      }
      if (formData.businessEmail && !formData.businessEmail.includes("@")) {
        setError("Please enter a valid email address.");
        return false;
      }
    }
    if (currentStep === 4) {
      if (!formData.currency) {
        setError("Please select a store currency.");
        return false;
      }
      if (!formData.timezone) {
        setError("Please select a store timezone.");
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (validateCurrentStep()) {
      setCurrentStep((prev) => Math.min(prev + 1, 6));
    }
  };

  const handlePrevious = () => {
    setError(null);
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  const handleComplete = async () => {
    setLoading(true);
    setError(null);

    try {
      let slug = existingWorkspace?.slug;

      // 1. Create Business Workspace if not already existing
      if (!slug) {
        const wsRes = await fetch("/api/workspaces", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: formData.businessName.trim(),
            category: formData.category,
          }),
        });

        const wsData = await wsRes.json();
        if (!wsRes.ok) {
          throw new Error(wsData.error || "Failed to create business workspace");
        }
        slug = wsData.workspace.slug;
      }

      // 2. Update Business Profile
      const profRes = await fetch(`/api/workspaces/${slug}/profile`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName: formData.businessName.trim(),
          businessDescription: formData.businessDescription.trim() || undefined,
          businessCategory: formData.category,
          businessEmail: formData.businessEmail.trim() || undefined,
          businessPhone: formData.businessPhone.trim() || undefined,
          website: formData.website.trim() || undefined,
          address: formData.address.trim() || undefined,
          city: formData.city.trim() || undefined,
          state: formData.state.trim() || undefined,
          country: formData.country,
          pincode: formData.pincode.trim() || undefined,
          currency: formData.currency,
          timezone: formData.timezone,
          defaultLanguage: formData.defaultLanguage,
        }),
      });

      if (!profRes.ok) {
        const profData = await profRes.json();
        throw new Error(profData.error || "Failed to save business profile details");
      }

      // 3. Save Business Policies
      const policyEntries: Array<{ type: PolicyType; title: string; content: string }> = [
        { type: PolicyType.SHIPPING, title: "Shipping Policy", content: formData.policies.shipping },
        { type: PolicyType.RETURN, title: "Return Policy", content: formData.policies.return },
        { type: PolicyType.EXCHANGE, title: "Exchange Policy", content: formData.policies.exchange },
        { type: PolicyType.CANCELLATION, title: "Cancellation Policy", content: formData.policies.cancellation },
        { type: PolicyType.PAYMENT, title: "Payment Policy", content: formData.policies.payment },
      ];

      for (const p of policyEntries) {
        if (p.content.trim()) {
          await fetch(`/api/workspaces/${slug}/policies`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              policyType: p.type,
              title: p.title,
              content: p.content,
              isActive: true,
            }),
          });
        }
      }

      // 4. Mark Onboarding as Complete
      await fetch(`/api/workspaces/${slug}/onboarding/complete`, {
        method: "POST",
      });

      // 5. Navigate to Dashboard
      router.push(`/dashboard/${slug}`);
      router.refresh();
    } catch (err) {
      console.error("Onboarding error:", err);
      setError(err instanceof Error ? err.message : "An unexpected error occurred");
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-4 sm:py-8">
      {/* Resuming Banner */}
      {existingWorkspace && (
        <div className="mb-4 p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-xs sm:text-sm flex items-center justify-between">
          <span>
            Resuming onboarding for <strong>{existingWorkspace.name}</strong> (/{existingWorkspace.slug}).
          </span>
          <span className="text-xs bg-amber-200 text-amber-900 px-2 py-0.5 rounded font-medium">Incomplete</span>
        </div>
      )}

      {/* Progress Bar & Header */}
      <div className="mb-6 sm:mb-8">
        <div className="flex items-center justify-between text-xs font-semibold text-[var(--ip-text-secondary)] uppercase tracking-wider mb-2">
          <span>Step {currentStep} of 6: {STEP_TITLES[currentStep - 1]}</span>
          <span>{Math.round((currentStep / 6) * 100)}% Complete</span>
        </div>
        <div className="w-full bg-[var(--ip-border)] h-2 rounded-full overflow-hidden">
          <div
            className="bg-[#833AB4] h-full transition-all duration-300 ease-out"
            style={{ width: `${(currentStep / 6) * 100}%` }}
          />
        </div>

        {/* Step Indicator Pills (Desktop) */}
        <div className="hidden sm:grid grid-cols-6 gap-2 mt-4">
          {STEP_TITLES.map((title, idx) => (
            <button
              key={title}
              disabled={idx + 1 > currentStep}
              onClick={() => idx + 1 < currentStep && setCurrentStep(idx + 1)}
              className={`text-left p-2 rounded-lg text-xs font-medium border transition ${
                currentStep === idx + 1
                  ? "bg-[var(--ip-lavender)] border-[#833AB4] text-[#833AB4] font-semibold"
                  : idx + 1 < currentStep
                  ? "bg-[var(--ip-surface)] border-[var(--ip-border)] text-[var(--ip-text-secondary)] hover:border-[var(--ip-border)] cursor-pointer"
                  : "bg-[var(--ip-bg-secondary)] border-[var(--ip-divider)] text-[var(--ip-text-muted)] cursor-not-allowed"
              }`}
            >
              <div className="text-[10px] text-[var(--ip-text-muted)]">0{idx + 1}</div>
              <div className="truncate">{title}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Main Card */}
      <div className="bg-[var(--ip-surface)] border border-[var(--ip-border)] rounded-2xl shadow-sm p-5 sm:p-10">
        {error && (
          <div className="mb-6 p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-sm flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="text-rose-500 hover:text-rose-700">×</button>
          </div>
        )}

        {/* Step 1: Welcome */}
        {currentStep === 1 && (
          <div className="text-center py-4 sm:py-6 space-y-6">
            <div className="inline-flex p-3 sm:p-4 rounded-2xl bg-[var(--ip-lavender)] text-[#833AB4] mb-2">
              <svg className="w-10 h-10 sm:w-12 sm:h-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[var(--ip-text)] tracking-tight">
              Welcome to InstaPilot
            </h2>
            <p className="text-[var(--ip-text-secondary)] max-w-xl mx-auto text-sm sm:text-base leading-relaxed">
              Your AI-powered sales assistant for Instagram. Automate customer product enquiries, verify inventory availability, take orders, and track deliveries with isolated business contexts.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 text-left max-w-2xl mx-auto pt-2">
              <div className="p-3.5 rounded-xl border border-[var(--ip-border)] bg-[var(--ip-bg-secondary)]">
                <h4 className="font-semibold text-[var(--ip-text)] text-xs sm:text-sm">Category Specialized</h4>
                <p className="text-[11px] sm:text-xs text-[var(--ip-text-secondary)] mt-1">Pre-tuned for Clothing, Jewellery, Food, Beauty, and crafts.</p>
              </div>
              <div className="p-3.5 rounded-xl border border-[var(--ip-border)] bg-[var(--ip-bg-secondary)]">
                <h4 className="font-semibold text-[var(--ip-text)] text-xs sm:text-sm">Deterministic Guardrails</h4>
                <p className="text-[11px] sm:text-xs text-[var(--ip-text-secondary)] mt-1">AI never mutates stock or pricing without validated domain services.</p>
              </div>
              <div className="p-3.5 rounded-xl border border-[var(--ip-border)] bg-[var(--ip-bg-secondary)]">
                <h4 className="font-semibold text-[var(--ip-text)] text-xs sm:text-sm">Strict Multi-Tenancy</h4>
                <p className="text-[11px] sm:text-xs text-[var(--ip-text-secondary)] mt-1">Your catalogs and customer chats are strictly isolated.</p>
              </div>
            </div>
            <div className="pt-4 sm:pt-6">
              <button
                type="button"
                onClick={handleNext}
                className="w-full sm:w-auto px-8 py-3.5 bg-[#833AB4] hover:bg-[#712F9D] text-white font-medium rounded-xl shadow-sm transition"
              >
                Get Started →
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Business Category */}
        {currentStep === 2 && (
          <div className="space-y-6">
            <div>
              <h3 className="text-xl sm:text-2xl font-bold text-[var(--ip-text)]">Choose Business Category</h3>
              <p className="text-xs sm:text-sm text-[var(--ip-text-secondary)] mt-1">
                Select your primary business category to optimize AI prompts and product attribute fields.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              {CATEGORY_CARDS.map((card) => {
                const isSelected = formData.category === card.type;
                return (
                  <div
                    key={card.type}
                    onClick={() => setFormData({ ...formData, category: card.type })}
                    className={`p-4 sm:p-5 rounded-xl border-2 transition cursor-pointer flex items-start space-x-3 sm:space-x-4 ${
                      isSelected
                        ? "border-blue-600 bg-[var(--ip-lavender)]/50 shadow-sm"
                        : "border-[var(--ip-border)] hover:border-[var(--ip-border)] bg-[var(--ip-surface)]"
                    }`}
                  >
                    <div className={`p-2 sm:p-2.5 rounded-xl shrink-0 ${isSelected ? "bg-[#833AB4] text-white" : "bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)]"}`}>
                      {card.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <h4 className="font-semibold text-[var(--ip-text)] text-sm sm:text-base truncate">{card.title}</h4>
                        {isSelected && (
                          <span className="text-[10px] sm:text-xs bg-[#833AB4] text-white px-2 py-0.5 rounded-full font-medium shrink-0 ml-2">Selected</span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--ip-text-secondary)] mt-1 leading-relaxed line-clamp-2">{card.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 3: Business Information */}
        {currentStep === 3 && (
          <div className="space-y-6">
            <div>
              <h3 className="text-xl sm:text-2xl font-bold text-[var(--ip-text)]">Business Details</h3>
              <p className="text-xs sm:text-sm text-[var(--ip-text-secondary)] mt-1">
                Enter your business details so the AI assistant can introduce your brand to customers.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
              <div className="sm:col-span-2">
                <label className="block text-xs sm:text-sm font-medium text-[var(--ip-text-secondary)]">Business Name *</label>
                <input
                  type="text"
                  required
                  value={formData.businessName}
                  onChange={(e) => setFormData({ ...formData, businessName: e.target.value })}
                  placeholder="e.g. Royal Silk Handlooms"
                  className="mt-1 block w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:ring-2 focus:ring-[#833AB4]/20 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs sm:text-sm font-medium text-[var(--ip-text-secondary)]">Short Business Description (Optional)</label>
                <textarea
                  rows={2}
                  value={formData.businessDescription}
                  onChange={(e) => setFormData({ ...formData, businessDescription: e.target.value })}
                  placeholder="What makes your products special? (e.g. Authentic hand-woven sarees straight from artisans)"
                  className="mt-1 block w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:ring-2 focus:ring-[#833AB4]/20 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-[var(--ip-text-secondary)]">Business Email (Optional)</label>
                <input
                  type="email"
                  value={formData.businessEmail}
                  onChange={(e) => setFormData({ ...formData, businessEmail: e.target.value })}
                  placeholder="orders@royalsilk.in"
                  className="mt-1 block w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:ring-2 focus:ring-[#833AB4]/20 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-[var(--ip-text-secondary)]">WhatsApp / Phone (Optional)</label>
                <input
                  type="tel"
                  value={formData.businessPhone}
                  onChange={(e) => setFormData({ ...formData, businessPhone: e.target.value })}
                  placeholder="+91 98765 43210"
                  className="mt-1 block w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:ring-2 focus:ring-[#833AB4]/20 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs sm:text-sm font-medium text-[var(--ip-text-secondary)]">Website or Store Link (Optional)</label>
                <input
                  type="url"
                  value={formData.website}
                  onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                  placeholder="https://www.royalsilk.in"
                  className="mt-1 block w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:ring-2 focus:ring-[#833AB4]/20 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs sm:text-sm font-medium text-[var(--ip-text-secondary)]">Store Address (Optional)</label>
                <input
                  type="text"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  placeholder="Shop No. 12, Handloom Complex, Main Road"
                  className="mt-1 block w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:ring-2 focus:ring-[#833AB4]/20 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-[var(--ip-text-secondary)]">City (Optional)</label>
                <input
                  type="text"
                  value={formData.city}
                  onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  placeholder="Kanchipuram"
                  className="mt-1 block w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:ring-2 focus:ring-[#833AB4]/20 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-[var(--ip-text-secondary)]">State (Optional)</label>
                <input
                  type="text"
                  value={formData.state}
                  onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                  placeholder="Tamil Nadu"
                  className="mt-1 block w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:ring-2 focus:ring-[#833AB4]/20 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-[var(--ip-text-secondary)]">Country</label>
                <input
                  type="text"
                  value={formData.country}
                  onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:ring-2 focus:ring-[#833AB4]/20 focus:outline-none bg-[var(--ip-bg-secondary)]"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-[var(--ip-text-secondary)]">Pincode (Optional)</label>
                <input
                  type="text"
                  value={formData.pincode}
                  onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
                  placeholder="631501"
                  className="mt-1 block w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:ring-2 focus:ring-[#833AB4]/20 focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* Step 4: Business Preferences */}
        {currentStep === 4 && (
          <div className="space-y-6">
            <div>
              <h3 className="text-xl sm:text-2xl font-bold text-[var(--ip-text)]">Store Preferences</h3>
              <p className="text-xs sm:text-sm text-[var(--ip-text-secondary)] mt-1">
                Configure your store currency, operating timezone, and default conversation language.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5">
              <div>
                <label className="block text-xs sm:text-sm font-medium text-[var(--ip-text-secondary)]">Store Currency</label>
                <select
                  value={formData.currency}
                  onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:ring-2 focus:ring-[#833AB4]/20 focus:outline-none bg-[var(--ip-surface)]"
                >
                  <option value="INR">INR (₹) - Indian Rupee</option>
                  <option value="USD">USD ($) - US Dollar</option>
                  <option value="AED">AED (د.إ) - UAE Dirham</option>
                  <option value="GBP">GBP (£) - British Pound</option>
                  <option value="EUR">EUR (€) - Euro</option>
                </select>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-[var(--ip-text-secondary)]">Timezone</label>
                <select
                  value={formData.timezone}
                  onChange={(e) => setFormData({ ...formData, timezone: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:ring-2 focus:ring-[#833AB4]/20 focus:outline-none bg-[var(--ip-surface)]"
                >
                  <option value="Asia/Kolkata">Asia/Kolkata (IST - UTC+5:30)</option>
                  <option value="Asia/Dubai">Asia/Dubai (GST - UTC+4:00)</option>
                  <option value="Asia/Singapore">Asia/Singapore (SGT - UTC+8:00)</option>
                  <option value="Europe/London">Europe/London (GMT/BST)</option>
                  <option value="America/New_York">America/New York (EST/EDT)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-[var(--ip-text-secondary)]">Default Language</label>
                <select
                  value={formData.defaultLanguage}
                  onChange={(e) => setFormData({ ...formData, defaultLanguage: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:ring-2 focus:ring-[#833AB4]/20 focus:outline-none bg-[var(--ip-surface)]"
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi (हिंदी)</option>
                  <option value="ta">Tamil (தமிழ்)</option>
                  <option value="te">Telugu (తెలుగు)</option>
                  <option value="kn">Kannada (ಕನ್ನಡ)</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Step 5: Business Policies */}
        {currentStep === 5 && (
          <div className="space-y-6">
            <div>
              <h3 className="text-xl sm:text-2xl font-bold text-[var(--ip-text)]">Business Policies</h3>
              <p className="text-xs sm:text-sm text-[var(--ip-text-secondary)] mt-1">
                Clear policies allow your AI sales assistant to answer shipping, returns, and payment queries accurately.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs sm:text-sm font-medium text-[var(--ip-text-secondary)]">Shipping Policy</label>
                <textarea
                  rows={2}
                  value={formData.policies.shipping}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      policies: { ...formData.policies, shipping: e.target.value },
                    })
                  }
                  className="mt-1 block w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:ring-2 focus:ring-[#833AB4]/20 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-[var(--ip-text-secondary)]">Return Policy</label>
                <textarea
                  rows={2}
                  value={formData.policies.return}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      policies: { ...formData.policies, return: e.target.value },
                    })
                  }
                  className="mt-1 block w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:ring-2 focus:ring-[#833AB4]/20 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-[var(--ip-text-secondary)]">Exchange Policy</label>
                <textarea
                  rows={2}
                  value={formData.policies.exchange}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      policies: { ...formData.policies, exchange: e.target.value },
                    })
                  }
                  className="mt-1 block w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:ring-2 focus:ring-[#833AB4]/20 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-[var(--ip-text-secondary)]">Cancellation Policy</label>
                <textarea
                  rows={2}
                  value={formData.policies.cancellation}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      policies: { ...formData.policies, cancellation: e.target.value },
                    })
                  }
                  className="mt-1 block w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:ring-2 focus:ring-[#833AB4]/20 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-[var(--ip-text-secondary)]">Payment Policy & Instructions</label>
                <textarea
                  rows={2}
                  value={formData.policies.payment}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      policies: { ...formData.policies, payment: e.target.value },
                    })
                  }
                  className="mt-1 block w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:ring-2 focus:ring-[#833AB4]/20 focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* Step 6: Review & Complete */}
        {currentStep === 6 && (
          <div className="space-y-6">
            <div>
              <h3 className="text-xl sm:text-2xl font-bold text-[var(--ip-text)]">Review & Complete Onboarding</h3>
              <p className="text-xs sm:text-sm text-[var(--ip-text-secondary)] mt-1">
                Review your business workspace configuration. You can edit any details by clicking Edit.
              </p>
            </div>

            <div className="space-y-3 sm:space-y-4">
              {/* Category & Basics */}
              <div className="p-3.5 sm:p-4 bg-[var(--ip-bg-secondary)] rounded-xl border border-[var(--ip-border)]">
                <div className="flex justify-between items-center mb-2">
                  <h4 className="text-xs sm:text-sm font-bold text-[var(--ip-text)] uppercase tracking-wide">Category & Brand</h4>
                  <button onClick={() => setCurrentStep(2)} className="text-xs text-[#833AB4] hover:underline">Edit</button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[var(--ip-text-secondary)]">Business Name:</span>{" "}
                    <strong className="text-[var(--ip-text)]">{formData.businessName}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--ip-text-secondary)]">Category:</span>{" "}
                    <strong className="text-[var(--ip-text)]">{formData.category}</strong>
                  </div>
                  {formData.businessDescription && (
                    <div className="sm:col-span-2">
                      <span className="text-[var(--ip-text-secondary)]">Description:</span>{" "}
                      <span className="text-[var(--ip-text)]">{formData.businessDescription}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Contact & Address */}
              <div className="p-3.5 sm:p-4 bg-[var(--ip-bg-secondary)] rounded-xl border border-[var(--ip-border)]">
                <div className="flex justify-between items-center mb-2">
                  <h4 className="text-xs sm:text-sm font-bold text-[var(--ip-text)] uppercase tracking-wide">Contact & Address</h4>
                  <button onClick={() => setCurrentStep(3)} className="text-xs text-[#833AB4] hover:underline">Edit</button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[var(--ip-text-secondary)]">Email:</span>{" "}
                    <span className="text-[var(--ip-text)]">{formData.businessEmail || "—"}</span>
                  </div>
                  <div>
                    <span className="text-[var(--ip-text-secondary)]">Phone:</span>{" "}
                    <span className="text-[var(--ip-text)]">{formData.businessPhone || "—"}</span>
                  </div>
                  <div>
                    <span className="text-[var(--ip-text-secondary)]">Website:</span>{" "}
                    <span className="text-[var(--ip-text)]">{formData.website || "—"}</span>
                  </div>
                  <div>
                    <span className="text-[var(--ip-text-secondary)]">Location:</span>{" "}
                    <span className="text-[var(--ip-text)]">
                      {[formData.city, formData.state, formData.country, formData.pincode].filter(Boolean).join(", ") || "—"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Preferences */}
              <div className="p-3.5 sm:p-4 bg-[var(--ip-bg-secondary)] rounded-xl border border-[var(--ip-border)]">
                <div className="flex justify-between items-center mb-2">
                  <h4 className="text-xs sm:text-sm font-bold text-[var(--ip-text)] uppercase tracking-wide">Preferences</h4>
                  <button onClick={() => setCurrentStep(4)} className="text-xs text-[#833AB4] hover:underline">Edit</button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className="text-[var(--ip-text-secondary)]">Currency:</span>{" "}
                    <strong className="text-[var(--ip-text)]">{formData.currency}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--ip-text-secondary)]">Timezone:</span>{" "}
                    <strong className="text-[var(--ip-text)]">{formData.timezone}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--ip-text-secondary)]">Language:</span>{" "}
                    <strong className="text-[var(--ip-text)]">{formData.defaultLanguage}</strong>
                  </div>
                </div>
              </div>

              {/* Policies */}
              <div className="p-3.5 sm:p-4 bg-[var(--ip-bg-secondary)] rounded-xl border border-[var(--ip-border)]">
                <div className="flex justify-between items-center mb-2">
                  <h4 className="text-xs sm:text-sm font-bold text-[var(--ip-text)] uppercase tracking-wide">Configured Policies</h4>
                  <button onClick={() => setCurrentStep(5)} className="text-xs text-[#833AB4] hover:underline">Edit</button>
                </div>
                <div className="space-y-1 text-xs">
                  <div><span className="font-semibold text-[var(--ip-text-secondary)]">Shipping:</span> <span className="text-[var(--ip-text-secondary)]">{formData.policies.shipping}</span></div>
                  <div><span className="font-semibold text-[var(--ip-text-secondary)]">Return:</span> <span className="text-[var(--ip-text-secondary)]">{formData.policies.return}</span></div>
                  <div><span className="font-semibold text-[var(--ip-text-secondary)]">Payment:</span> <span className="text-[var(--ip-text-secondary)]">{formData.policies.payment}</span></div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Navigation Buttons */}
        <div className="mt-8 pt-6 border-t border-[var(--ip-border)] flex flex-col-reverse sm:flex-row justify-between items-center gap-3">
          {currentStep > 1 ? (
            <button
              type="button"
              onClick={handlePrevious}
              disabled={loading}
              className="w-full sm:w-auto px-5 py-2.5 border border-[var(--ip-border)] rounded-xl text-sm font-medium text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)] transition"
            >
              ← Back
            </button>
          ) : (
            <div className="hidden sm:block" />
          )}

          {currentStep > 1 && currentStep < 6 && (
            <button
              type="button"
              onClick={handleNext}
              className="w-full sm:w-auto px-6 py-2.5 bg-[#833AB4] hover:bg-[#712F9D] text-white rounded-xl text-sm font-medium shadow-sm transition"
            >
              Next Step →
            </button>
          )}

          {currentStep === 6 && (
            <button
              type="button"
              onClick={handleComplete}
              disabled={loading}
              className="w-full sm:w-auto px-8 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold shadow-md transition disabled:opacity-50"
            >
              {loading ? "Saving Setup..." : "Complete Setup & Go to Dashboard"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
