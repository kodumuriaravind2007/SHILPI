import { CheckCircle2, X } from 'lucide-react'

const ROLE_GUIDE = {
  supervisor: [
    'Tap the microphone or type a site extra (item, room, price).',
    'Review the read-back digits and tap Confirm & Send to Homeowner.',
    'Wait for Approved clearance before marking Work Started.',
  ],
  homeowner: [
    'Review incoming change orders and verify exact scope & quoted ₹ price.',
    'Use Materials Shop to configure a wardrobe or purchase materials separately.',
    'Request an installation quote when ready; approve labour before work begins.',
  ],
  studio_owner: [
    'Monitor Approved Before Work Began compliance in real time.',
    'Inspect frozen approval snapshots, audit timelines, and materials orders.',
    'Manage catalogue stock/prices and export SQLite database backups in Settings.',
  ],
}

export function OnboardingBanner({ role, visible, onDismiss }) {
  if (!visible) return null
  const steps = ROLE_GUIDE[role] || ROLE_GUIDE.homeowner

  return (
    <div className="studio-card p-4 bg-[#F3E3C3]/65 border-[#E8D8BD] mb-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-[#6B1D2A]">
            Quick Workspace Guide
          </p>
          <ul className="mt-2 space-y-1.5">
            {steps.map((s, i) => (
              <li key={i} className="text-xs text-[#49372B] flex items-start gap-2">
                <CheckCircle2 size={14} className="text-[#6B1D2A] shrink-0 mt-0.5" />
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss guide"
          className="p-1.5 rounded-lg text-[#816D60] hover:text-[#49372B] hover:bg-[#FFF8EA] transition-colors"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  )
}
