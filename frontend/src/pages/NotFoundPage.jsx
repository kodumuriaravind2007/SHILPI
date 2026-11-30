import { Link } from 'react-router-dom'
import { ArrowLeft, Compass } from 'lucide-react'
import { Logo } from '../components/ui/Logo'

export default function NotFoundPage() {
  return (
    <div className="min-h-dvh bg-[#FBF3E4] flex flex-col items-center justify-center px-4 py-12">
      <div className="max-w-md w-full studio-card p-8 bg-[#FFF8EA] text-center space-y-4">
        <div className="flex justify-center">
          <Logo size="md" />
        </div>
        <div className="w-12 h-12 rounded-xl bg-[#F3E3C3] border border-[#E8D8BD] flex items-center justify-center text-[#6B1D2A] mx-auto">
          <Compass size={22} />
        </div>
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#C07D18]">Error 404</p>
          <h1 className="font-display font-extrabold text-2xl text-[#49372B] mt-1">Page not found</h1>
          <p className="text-xs text-[#816D60] mt-1.5">
            The workspace link or document you requested does not exist or may have moved.
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white text-xs font-bold shadow-action transition-colors"
        >
          <ArrowLeft size={14} /> Return to SHILPI
        </Link>
      </div>
    </div>
  )
}
