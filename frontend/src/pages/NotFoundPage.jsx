import { Link } from 'react-router-dom'
import { ArrowLeft, Compass } from 'lucide-react'
import { Logo } from '../components/ui/Logo'

export default function NotFoundPage() {
  return (
    <div className="min-h-dvh bg-[#F5F5F0] flex flex-col items-center justify-center px-4 py-12">
      <div className="max-w-md w-full studio-card p-8 bg-white text-center space-y-4">
        <div className="flex justify-center">
          <Logo size="md" />
        </div>
        <div className="w-12 h-12 rounded-xl bg-[#F5F5F0] border border-[#E3E5DF] flex items-center justify-center text-forest-500 mx-auto">
          <Compass size={22} />
        </div>
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-brass-600">Error 404</p>
          <h1 className="font-display font-extrabold text-2xl text-charcoal mt-1">Page not found</h1>
          <p className="text-xs text-slateMuted mt-1.5">
            The workspace link or document you requested does not exist or may have moved.
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg bg-forest-500 hover:bg-forest-600 text-white text-xs font-bold shadow-action"
        >
          <ArrowLeft size={14} /> Return to SHILPI
        </Link>
      </div>
    </div>
  )
}
