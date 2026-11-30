import { useState } from 'react'
import clsx from 'clsx'
import { Delete, Check, X } from 'lucide-react'
import { formatINR } from '../utils/api'

export function NumPad({
  value = '',
  onConfirm,
  onCancel,
  label = 'Enter amount (₹)',
  isQuantity = false,
}) {
  const [input, setInput] = useState(value && Number(value) > 0 ? String(Math.round(Number(value))) : '')

  const press = (key) => {
    if (key === 'del') {
      setInput(p => p.slice(0, -1))
    } else if (key === 'clear') {
      setInput('')
    } else if (input.length < (isQuantity ? 4 : 9)) {
      setInput(p => (p === '0' ? key : p + key))
    }
  }

  const numVal = Number(input || 0)
  const display = isQuantity ? (input || '0') : formatINR(numVal)
  const presets = isQuantity ? [1, 2, 3, 4, 6] : [5000, 8000, 9000, 15000, 45000]

  return (
    <div className="bg-[#FFF8EA] border border-[#E8D8BD] rounded-xl p-4 shadow-card">
      <div className="flex items-center justify-between mb-2">
        <p className="text-[#816D60] text-xs font-semibold uppercase tracking-wide">{label}</p>
        <button type="button" onClick={onCancel} className="text-[#816D60] hover:text-[#49372B] p-1">
          <X size={18} />
        </button>
      </div>

      <div className="bg-[#FBF3E4] border border-[#E8D8BD] rounded-lg py-3 px-4 mb-3 text-center">
        <span className="text-3xl font-extrabold font-display text-[#49372B] tabular-nums">
          {display}
        </span>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-2 mb-2">
        {presets.map(p => (
          <button
            key={p}
            type="button"
            onClick={() => setInput(String(p))}
            className="shrink-0 px-3 py-1.5 rounded-lg bg-[#F3E3C3] hover:bg-[#FDF3F4] border border-[#E8D8BD] text-xs font-semibold text-[#49372B] tabular-nums transition-colors"
          >
            {isQuantity ? `×${p}` : formatINR(p)}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2 mb-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'del'].map(k => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            className={clsx(
              'numpad-btn',
              k === 'del' && 'text-red-700',
              k === 'clear' && 'text-xs font-semibold text-[#816D60] uppercase'
            )}
          >
            {k === 'del' ? <Delete size={20} /> : k === 'clear' ? 'Clear' : k}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          className="tap-target rounded-lg bg-[#F3E3C3] hover:bg-[#E8D8BD] border border-[#E8D8BD] text-[#49372B] font-semibold text-sm transition-colors"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => onConfirm(numVal)}
          disabled={!input || numVal <= 0}
          className="tap-target rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white font-bold text-sm flex items-center justify-center gap-1.5 disabled:opacity-40 transition-colors"
        >
          <Check size={17} /> Apply
        </button>
      </div>
    </div>
  )
}

export function DropdownPad({ options, label, currentValue, onSelect, onCancel }) {
  const [customVal, setCustomVal] = useState('')

  return (
    <div className="bg-[#FFF8EA] border border-[#E8D8BD] rounded-xl p-4 shadow-card">
      <div className="flex items-center justify-between mb-3">
        <p className="text-[#816D60] text-xs font-semibold uppercase tracking-wide">{label}</p>
        <button type="button" onClick={onCancel} className="text-[#816D60] hover:text-[#49372B] p-1">
          <X size={18} />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
        {options.map(opt => {
          const active = currentValue && currentValue.toLowerCase() === opt.toLowerCase()
          return (
            <button
              key={opt}
              type="button"
              onClick={() => onSelect(opt)}
              className={clsx(
                'min-h-[46px] rounded-lg px-3 py-2 text-sm font-semibold capitalize text-left transition-colors border',
                active
                  ? 'bg-[#FDF3F4] border-[#6B1D2A] text-[#6B1D2A]'
                  : 'bg-[#FBF3E4] hover:bg-[#F3E3C3] border-[#E8D8BD] text-[#49372B]'
              )}
            >
              {opt}
            </button>
          )
        })}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (customVal.trim()) onSelect(customVal.trim())
        }}
        className="mt-3 flex gap-2"
      >
        <input
          type="text"
          value={customVal}
          onChange={e => setCustomVal(e.target.value)}
          placeholder="Or type custom..."
          className="flex-1 bg-[#FBF3E4] border border-[#E8D8BD] rounded-lg px-3 py-2.5 text-sm text-[#49372B] placeholder-[#816D60] focus:outline-none focus:border-[#6B1D2A]"
        />
        <button
          type="submit"
          disabled={!customVal.trim()}
          className="px-4 rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white text-sm font-semibold disabled:opacity-40 transition-colors"
        >
          Set
        </button>
      </form>
    </div>
  )
}
