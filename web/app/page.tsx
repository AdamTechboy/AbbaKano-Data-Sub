import Link from 'next/link';

const SERVICES = [
  { icon: '📶', title: 'Data Bundles', description: 'MTN, Airtel, Glo and 9mobile plans delivered in seconds at agent-friendly prices.' },
  { icon: '📱', title: 'Airtime Top-up', description: 'Recharge any Nigerian network instantly, from ₦50 with no hidden charges.' },
  { icon: '⚡', title: 'Electricity Bills', description: 'Prepaid meter tokens for all DISCOs, generated and sent to you immediately.' },
  { icon: '📺', title: 'Cable TV', description: 'DStv, GOtv and Startimes subscriptions renewed with one tap.' },
  { icon: '🎓', title: 'Exam PINs', description: 'WAEC, NECO, NABTEB and JAMB PINs available around the clock.' },
  { icon: '🤝', title: 'Agent Network', description: 'Become an agent or reseller and earn on every sale in your downline.' },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white">
      {/* Nav */}
      <header className="sticky top-0 z-40 border-b border-slate-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-sm font-black text-white">TBC</span>
            <span className="text-lg font-extrabold tracking-tight text-slate-900">TECHBOYCOPY</span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a href="#services" className="hover:text-brand-600">Services</a>
            <a href="#agents" className="hover:text-brand-600">Agents</a>
            <a href="#faq" className="hover:text-brand-600">FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/login" className="btn-secondary">Sign in</Link>
            <Link href="/register" className="btn-primary">Get started</Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="bg-gradient-to-b from-brand-50 via-white to-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 md:grid-cols-2 md:items-center md:py-24">
          <div>
            <p className="mb-3 inline-flex items-center rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
              Made for Nigeria · Secured wallet · Instant delivery
            </p>
            <h1 className="text-4xl font-black leading-tight tracking-tight text-slate-900 md:text-5xl">
              Buy data, airtime and pay bills — <span className="text-brand-600">in one place.</span>
            </h1>
            <p className="mt-4 max-w-lg text-base leading-relaxed text-slate-600">
              TBC VTU gives customers a fast, secure wallet for every Nigerian network and biller — and gives
              agents and resellers real pricing, commissions and sub-agent management tools.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/register" className="btn-primary px-6 py-3 text-base">Create free account</Link>
              <Link href="/login" className="btn-secondary px-6 py-3 text-base">I already have an account</Link>
            </div>
            <p className="mt-4 text-xs text-slate-500">
              Fund with Paystack · Transaction PIN protected · Pending orders stay pending until confirmed
            </p>
          </div>
          <div className="relative mx-auto w-full max-w-sm">
            <div className="card p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500">Wallet balance</p>
                  <p className="text-3xl font-black text-slate-900">₦24,850.00</p>
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">Protected</span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                {['MTN 2GB', 'Airtel 1GB', 'Glo 5GB', '9mobile 3GB'].map((label) => (
                  <div key={label} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5">
                    <p className="text-sm font-bold text-slate-800">{label}</p>
                    <p className="text-xs text-slate-500">from ₦990</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 rounded-lg bg-brand-600 px-4 py-3 text-center text-sm font-semibold text-white">
                Purchase delivered in seconds
              </div>
            </div>
            <div className="card absolute -bottom-6 -left-4 hidden w-52 p-4 md:block">
              <p className="text-xs font-medium text-slate-500">Agent earnings this week</p>
              <p className="mt-1 text-xl font-black text-emerald-600">+₦4,120.50</p>
            </div>
          </div>
        </div>
      </section>

      {/* Services */}
      <section id="services" className="mx-auto max-w-6xl px-4 py-16">
        <div className="mb-10 text-center">
          <h2 className="text-2xl font-extrabold text-slate-900 md:text-3xl">Everything your customers ask for</h2>
          <p className="mt-2 text-sm text-slate-600">One wallet, every major Nigerian service, priced from a single admin dashboard.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map((s) => (
            <div key={s.title} className="card p-5 transition-shadow hover:shadow-lg">
              <span className="text-2xl">{s.icon}</span>
              <h3 className="mt-3 text-base font-bold text-slate-900">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{s.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Agents */}
      <section id="agents" className="bg-slate-900 py-16 text-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 md:grid-cols-2 md:items-center">
          <div>
            <h2 className="text-2xl font-extrabold md:text-3xl">A real agent &amp; reseller system</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Master agents bring on sub-agents. Every level gets its own pricing, commissions are configured per
              product and settled from an auditable ledger, and the administrator controls the entire hierarchy.
            </p>
            <ul className="mt-5 space-y-2.5 text-sm text-slate-200">
              <li>✓ Agent-level pricing: fixed, percentage or per-product overrides</li>
              <li>✓ Buyer + parent-agent commissions with approval workflow</li>
              <li>✓ Independent referral rewards — never mixed with commissions</li>
              <li>✓ Withdrawal requests reviewed from the admin dashboard</li>
            </ul>
            <Link href="/register" className="btn-primary mt-7 px-6 py-3 text-base">Become an agent</Link>
          </div>
          <div className="rounded-2xl border border-slate-700 bg-slate-800/60 p-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Administrator dashboard</p>
            <div className="mt-4 space-y-3">
              {[
                ['Customers', '12,480', 'active 9,214'],
                ['Successful transactions', '₦18.4M volume', 'pending 32'],
                ['Commissions paid', '₦1.02M', 'awaiting approval ₦84k'],
              ].map(([title, big, small]) => (
                <div key={title} className="flex items-center justify-between rounded-xl bg-slate-900/70 px-4 py-3">
                  <div>
                    <p className="text-xs text-slate-400">{title}</p>
                    <p className="text-lg font-bold">{big}</p>
                  </div>
                  <span className="text-xs text-slate-400">{small}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-4xl px-4 py-16">
        <h2 className="mb-8 text-center text-2xl font-extrabold text-slate-900">Frequently asked</h2>
        <div className="space-y-4">
          {[
            ['How fast are deliveries?', 'Airtime and data are delivered the moment the provider confirms your order. If a network is slow, your transaction stays PENDING — never marked successful without confirmation — and your wallet is refunded automatically if it fails.'],
            ['How do I fund my wallet?', 'Fund instantly with your card or bank transfer through Paystack. Virtual account (dedicated bank transfer) funding becomes available when the platform owner enables that provider.'],
            ['How do agent commissions work?', 'The administrator configures commission rules per product, service and agent level. Your earnings land in the same secure wallet, and every payout is recorded in an auditable ledger.'],
            ['Is my money safe?', 'Balances are stored in an exact integer ledger in PostgreSQL, debits are atomic and locked against double-spending, and every administrative action is written to an audit log.'],
          ].map(([q, a]) => (
            <div key={q} className="card p-5">
              <p className="text-sm font-bold text-slate-900">{q}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{a}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-slate-100 bg-slate-50">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-sm text-slate-500 md:flex-row">
          <p>TBC VTU · © {new Date().getFullYear()} TECHBOYCOPY. All rights reserved.</p>
          <div className="flex gap-5">
            <Link href="/login" className="hover:text-brand-600">Sign in</Link>
            <Link href="/register" className="hover:text-brand-600">Create account</Link>
            <Link href="/admin/login" className="hover:text-brand-600">Admin</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
