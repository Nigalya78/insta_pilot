import Link from "next/link";
import { auth } from "@/auth";

export const instant = false;

export default async function Home() {
  const session = await auth();

  return (
    <div className="min-h-screen bg-slate-900 text-white flex flex-col justify-between">
      {/* Navigation */}
      <nav className="max-w-7xl mx-auto w-full px-6 py-6 flex items-center justify-between border-b border-slate-800">
        <div className="flex items-center space-x-3">
          <span className="text-2xl font-extrabold tracking-tight bg-gradient-to-r from-blue-400 to-indigo-400 bg-clip-text text-transparent">
            InstaPilot
          </span>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-900/60 text-blue-300 border border-blue-700/50">
            AI Sales Assistant
          </span>
        </div>
        <div className="flex items-center space-x-4 text-sm font-medium">
          {session?.user ? (
            <Link
              href="/dashboard"
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 transition text-white"
            >
              Go to Dashboard
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="text-slate-300 hover:text-white transition px-3 py-2"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 transition text-white"
              >
                Get Started
              </Link>
            </>
          )}
        </div>
      </nav>

      {/* Hero Section */}
      <main className="max-w-4xl mx-auto px-6 py-20 text-center">
        <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-white leading-tight">
          Automate Instagram Direct Sales with{" "}
          <span className="bg-gradient-to-r from-blue-400 to-indigo-300 bg-clip-text text-transparent">
            Context-Aware AI
          </span>
        </h1>
        <p className="mt-6 text-lg sm:text-xl text-slate-400 max-w-2xl mx-auto leading-relaxed">
          InstaPilot empowers businesses across Clothing, Jewellery, Food, and Beauty to answer product enquiries, verify stock, and manage orders 24/7.
        </p>

        <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
          {session?.user ? (
            <Link
              href="/dashboard"
              className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 font-semibold text-white shadow-lg shadow-blue-500/25 transition"
            >
              Open Workspace Dashboard →
            </Link>
          ) : (
            <>
              <Link
                href="/register"
                className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 font-semibold text-white shadow-lg shadow-blue-500/25 transition"
              >
                Create Free Account
              </Link>
              <Link
                href="/login"
                className="w-full sm:w-auto px-8 py-3.5 rounded-xl border border-slate-700 hover:border-slate-600 hover:bg-slate-800/50 font-semibold text-slate-300 transition"
              >
                Sign In to Account
              </Link>
            </>
          )}
        </div>

        {/* Feature Grid */}
        <div className="mt-20 grid grid-cols-1 sm:grid-cols-3 gap-6 text-left">
          <div className="p-6 rounded-xl border border-slate-800 bg-slate-900/50 backdrop-blur">
            <h3 className="text-base font-semibold text-white">
              Strict Multi-Tenancy
            </h3>
            <p className="mt-2 text-sm text-slate-400">
              Each business workspace has isolated catalogs, orders, and conversation contexts.
            </p>
          </div>
          <div className="p-6 rounded-xl border border-slate-800 bg-slate-900/50 backdrop-blur">
            <h3 className="text-base font-semibold text-white">
              Argon2id Security
            </h3>
            <p className="mt-2 text-sm text-slate-400">
              Enterprise-grade password hashing with state-of-the-art Argon2id cryptographic parameters.
            </p>
          </div>
          <div className="p-6 rounded-xl border border-slate-800 bg-slate-900/50 backdrop-blur">
            <h3 className="text-base font-semibold text-white">
              Deterministic AI Tools
            </h3>
            <p className="mt-2 text-sm text-slate-400">
              AI proposes validated tool calls; domain services execute all inventory and order mutations.
            </p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800 py-6 text-center text-xs text-slate-500">
        &copy; {new Date().getFullYear()} InstaPilot. Multi-tenant Instagram AI Sales Assistant.
      </footer>
    </div>
  );
}
