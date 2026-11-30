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
    <div className="bg-white border border-[#E3E5DF] rounded-xl p-4 shadow-card">
      <div className="flex items-center justify-between mb-2">
        <p className="text-slateMuted text-xs font-semibold uppercase tracking-wide">{label}</p>
        <button type="button" onClick={onCancel} className="text-slateMuted hover:text-charcoal p-1">
          <X size={18} />
        </button>
      </div>

      <div className="bg-[#FAF9F6] border border-[#E3E5DF] rounded-lg py-3 px-4 mb-3 text-center">
        <span className="text-3xl font-extrabold font-display text-charcoal tabular-nums">
          {display}
        </span>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-2 mb-2">
        {presets.map(p => (
          <button
            key={p}
            type="button"
            onClick={() => setInput(String(p))}
            className="shrink-0 px-3 py-1.5 rounded-lg bg-[#F5F5F0] hover:bg-forest-50 border border-[#E3E5DF] text-xs font-semibold text-charcoal tabular-nums"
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
              k === 'clear' && 'text-xs font-semibold text-slateMuted uppercase'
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
          className="tap-target rounded-lg bg-[#F5F5F0] hover:bg-[#E3E5DF] border border-[#E3E5DF] text-charcoal font-semibold text-sm"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => onConfirm(numVal)}
          disabled={!input || numVal <= 0}
          className="tap-target rounded-lg bg-forest-500 hover:bg-forest-600 text-white font-bold text-sm flex items-center justify-center gap-1.5 disabled:opacity-40"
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
    <div className="bg-white border border-[#E3E5DF] rounded-xl p-4 shadow-card">
      <div className="flex items-center justify-between mb-3">
        <p className="text-slateMuted text-xs font-semibold uppercase tracking-wide">{label}</p>
        <button type="button" onClick={onCancel} className="text-slateMuted hover:text-charcoal p-1">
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
                  ? 'bg-forest-50 border-forest-500 text-forest-700'
                  : 'bg-[#FAF9F6] hover:bg-[#F5F5F0] border-[#E3E5DF] text-charcoal'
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
          className="flex-1 bg-[#FAF9F6] border border-[#E3E5DF] rounded-lg px-3 py-2.5 text-sm text-charcoal placeholder-slateMuted focus:outline-none focus:border-forest-500"
        />
        <button
          type="submit"
          disabled={!customVal.trim()}
          className="px-4 rounded-lg bg-forest-500 text-white text-sm font-semibold disabled:opacity-40"
        >
          Set
        </button>
      </form>
    </div>
  )
}
