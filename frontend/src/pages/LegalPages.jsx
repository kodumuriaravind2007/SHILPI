import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Logo } from '../components/ui/Logo'

export function PrivacyPolicyPage() {
  return (
    <div className="min-h-dvh bg-[#FBF3E4] py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Logo size="md" />
          <Link to="/" className="px-3.5 py-2 rounded-lg bg-[#FFF8EA] border border-[#E8D8BD] text-xs font-bold text-[#49372B] inline-flex items-center gap-1.5">
            <ArrowLeft size={14} /> Back
          </Link>
        </div>

        <article className="studio-card p-6 sm:p-8 bg-[#FFF8EA] space-y-4 text-sm text-[#49372B] leading-relaxed">
          <h1 className="font-display font-extrabold text-2xl">SHILPI Privacy Policy</h1>
          <p className="text-xs text-[#816D60]">Last updated: November 2026</p>

          <section className="space-y-1.5">
            <h2 className="font-display font-bold text-base">1. Information We Process</h2>
            <p className="text-xs sm:text-sm text-[#816D60]">
              SHILPI stores account registration details (name, email, role, site assignment), change-order scope descriptions, approval snapshots, material orders, and optional uploaded site photos strictly to support studio-client project documentation.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-display font-bold text-base">2. Microphone & Voice Evidence</h2>
            <p className="text-xs sm:text-sm text-[#816D60]">
              Voice capture runs only when you explicitly tap the microphone button. Optional homeowner approval voice recordings require explicit consent before recording. Acoustic similarity scores are experimental demo indicators and are not used as a standalone legal biometric identity system.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-display font-bold text-base">3. Site Isolation & Retention</h2>
            <p className="text-xs sm:text-sm text-[#816D60]">
              Project change orders, materials orders, and site evidence are isolated per authorized project site. You may request account deletion anytime in Account Settings, which disables your login and anonymizes personal profile fields while keeping immutable project audit records intact.
            </p>
          </section>
        </article>
      </div>
    </div>
  )
}

export function TermsPage() {
  return (
    <div className="min-h-dvh bg-[#FBF3E4] py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Logo size="md" />
          <Link to="/" className="px-3.5 py-2 rounded-lg bg-[#FFF8EA] border border-[#E8D8BD] text-xs font-bold text-[#49372B] inline-flex items-center gap-1.5">
            <ArrowLeft size={14} /> Back
          </Link>
        </div>

        <article className="studio-card p-6 sm:p-8 bg-[#FFF8EA] space-y-4 text-sm text-[#49372B] leading-relaxed">
          <h1 className="font-display font-extrabold text-2xl">SHILPI Terms of Service</h1>
          <p className="text-xs text-[#816D60]">Last updated: November 2026</p>

          <section className="space-y-1.5">
            <h2 className="font-display font-bold text-base">1. Digital Approval Record Scope</h2>
            <p className="text-xs sm:text-sm text-[#816D60]">
              SHILPI records change-order revisions, quoted prices, and homeowner confirmations for interior design transparency. Exported approval records are digital workflow records and do not replace legally notarized construction contracts or statutory e-signatures.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-display font-bold text-base">2. Materials Shop & Demo Orders</h2>
            <p className="text-xs sm:text-sm text-[#816D60]">
              Catalogue prices shown in the Materials Shop are illustrative demo prices. Placing a materials order under "Pay later — demo order" does not authorize site installation labour; installation requires a separate priced change order approved by the homeowner.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-display font-bold text-base">3. Authorized Access</h2>
            <p className="text-xs sm:text-sm text-[#816D60]">
              Users must access only their assigned site and role workspace. Scope revisions automatically withdraw prior approvals and require fresh homeowner confirmation.
            </p>
          </section>
        </article>
      </div>
    </div>
  )
}
