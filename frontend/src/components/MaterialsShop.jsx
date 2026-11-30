import { useState, useMemo, useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import {
  Search, ShoppingCart, Package, ArrowLeft, ArrowRight, Check, Plus, Minus,
  Trash2, AlertTriangle, CheckCircle2, Wrench, SlidersHorizontal, Sparkles, Info
} from 'lucide-react'
import api, { formatINR, formatINRPaise, formatDateTime, makeRequestId } from '../utils/api'
import { trackEvent } from '../utils/telemetry'
import { EmptyState } from './ui/EmptyState'
import { LoadingSkeleton } from './ui/LoadingSkeleton'

const SHOP_LABELS = {
  en: {
    title: 'Materials Shop',
    subtitle: 'Demo prices shown per sheet, piece, pair or set. Buying materials is separate from site installation approval.',
    modeWardrobe: 'Build a Wardrobe',
    modeCatalog: 'Shop Individual Items',
    modeCart: 'Cart',
    modeOrders: 'My Orders',
    placeOrder: 'Place materials order',
    payLater: 'Pay later — demo order',
    installNotIncluded: 'Materials only — carpentry & site installation is NOT included and requires a separate supervisor quote & approval.',
    requestInstall: 'Request installation quote',
    reviewSelections: 'Review selections',
    addBundleToCart: 'Add Wardrobe Materials to Cart',
    orderConfirmed: 'Materials Order Placed',
  },
  hi: {
    title: 'मटेरियल शॉप',
    subtitle: 'डेमो कीमतें प्रति शीट, पीस, जोड़ी या सेट में हैं। मटेरियल खरीद और इंस्टॉलेशन मंज़ूरी अलग निर्णय हैं।',
    modeWardrobe: 'अलमारी डिज़ाइन करें',
    modeCatalog: 'अलग आइटम खरीदें',
    modeCart: 'कार्ट',
    modeOrders: 'मेरे ऑर्डर',
    placeOrder: 'मटेरियल ऑर्डर दें',
    payLater: 'बाद में भुगतान — डेमो ऑर्डर',
    installNotIncluded: 'केवल सामग्री — कारपेंटरी और इंस्टॉलेशन शामिल नहीं है; इसके लिए सुपरवाइज़र से अलग कोट लें।',
    requestInstall: 'इंस्टॉलेशन कोट मांगें',
    reviewSelections: 'चयन देखें',
    addBundleToCart: 'अलमारी सामग्री कार्ट में जोड़ें',
    orderConfirmed: 'मटेरियल ऑर्डर दर्ज हो गया',
  },
  te: {
    title: 'మెటీరియల్స్ షాప్',
    subtitle: 'డెమో ధరలు షీట్, పీస్, జత లేదా సెట్ ప్రకారం చూపబడతాయి. మెటీరియల్ కొనుగోలు మరియు ఇన్‌స్టాలేషన్ ఆమోదం వేరువేరు నిర్ణయాలు.',
    modeWardrobe: 'వార్డ్‌రోబ్ నిర్మించండి',
    modeCatalog: 'విడి వస్తువులు కొనండి',
    modeCart: 'కార్ట్',
    modeOrders: 'నా ఆర్డర్లు',
    placeOrder: 'మెటీరియల్స్ ఆర్డర్ చేయండి',
    payLater: 'తర్వాత చెల్లించండి — డెమో ఆర్డర్',
    installNotIncluded: 'మెటీరియల్స్ మాత్రమే — ఇన్‌స్టాలేషన్ ఛార్జీలు ఇందులో లేవు; సూపర్‌వైజర్ నుండి ప్రత్యేక కోట్ తీసుకోవాలి.',
    requestInstall: 'ఇన్‌స్టాలేషన్ కోట్ అభ్యర్థించండి',
    reviewSelections: 'ఎంపికలను సమీక్షించండి',
    addBundleToCart: 'వార్డ్‌రోబ్ మెటీరియల్స్ కార్ట్‌కు జోడించండి',
    orderConfirmed: 'మెటీరియల్స్ ఆర్డర్ నమోదైంది',
  },
  ta: {
    title: 'பொருட்கள் கடை',
    subtitle: 'டெமோ விலைகள் ஷீட், பீஸ், ஜோடி அல்லது செட் அடிப்படையில் காட்டப்படுகின்றன. பொருள் வாங்குதல் மற்றும் நிறுவல் ஒப்புதல் தனித்தனியானவை.',
    modeWardrobe: 'வார்ட்ரோப் வடிவமைக்கவும்',
    modeCatalog: 'தனி பொருட்கள் வாங்கவும்',
    modeCart: 'கார்ட்',
    modeOrders: 'என் ஆர்டர்கள்',
    placeOrder: 'பொருட்கள் ஆர்டர் செய்',
    payLater: 'பின்னர் செலுத்தவும் — டெமோ ஆர்டர்',
    installNotIncluded: 'பொருட்கள் மட்டும் — நிறுவல் மற்றும் தச்சு வேலை சேர்க்கப்படவில்லை; தனி ஒப்புதல் தேவை.',
    requestInstall: 'நிறுவல் விலைக்கேற்பு கோருங்கள்',
    reviewSelections: 'தேர்வுகளை சரிபார்க்கவும்',
    addBundleToCart: 'வார்ட்ரோப் பொருட்களை கார்ட்டில் சேர்க்கவும்',
    orderConfirmed: 'பொருட்கள் ஆர்டர் உறுதிசெய்யப்பட்டது',
  },
}

const CATEGORIES = [
  { id: 'all', label: 'All Materials' },
  { id: 'plywood', label: 'Plywood' },
  { id: 'solid_wood', label: 'Solid Wood' },
  { id: 'finishes', label: 'Finishes' },
  { id: 'handles', label: 'Handles' },
  { id: 'hinges', label: 'Hinges' },
  { id: 'drawer_channels', label: 'Drawer Channels' },
]

export default function MaterialsShop({ siteId, siteName, siteAddress, language = 'en', onInstallationRequested }) {
  const L = SHOP_LABELS[language] || SHOP_LABELS.en
  const qc = useQueryClient()

  const [view, setView] = useState('wardrobe') // wardrobe | catalog | cart | orders
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [maxPriceFilter, setMaxPriceFilter] = useState('')
  const [inStockOnly, setInStockOnly] = useState(false)
  const [cardQtyMap, setCardQtyMap] = useState({})

  // Guided Wardrobe Wizard state (persisted across back/forward steps without losing selections)
  const [wizStep, setWizStep] = useState(1) // 1..6 (6 = Itemised Review)
  const [wardrobeName, setWardrobeName] = useState('Guest Bedroom Wardrobe')
  const [wardrobeRoom, setWardrobeRoom] = useState('guest bedroom')
  const [bodyGroup, setBodyGroup] = useState('plywood') // plywood | solid_wood
  const [selectedBodyId, setSelectedBodyId] = useState(null)
  const [bodyQty, setBodyQty] = useState(6)
  const [selectedFinishId, setSelectedFinishId] = useState(null)
  const [finishQty, setFinishQty] = useState(4)
  const [selectedHandleId, setSelectedHandleId] = useState(null)
  const [handleQty, setHandleQty] = useState(4)
  const [selectedHingeId, setSelectedHingeId] = useState(null)
  const [hingeQty, setHingeQty] = useState(6)
  const [includeHinges, setIncludeHinges] = useState(true)
  const [selectedChannelId, setSelectedChannelId] = useState(null)
  const [channelQty, setChannelQty] = useState(2)
  const [includeChannels, setIncludeChannels] = useState(true)
  const [addingBundle, setAddingBundle] = useState(false)

  // Checkout & Recovery state
  const [clientOrderId, setClientOrderId] = useState(() => makeRequestId())
  const [deliveryAddress, setDeliveryAddress] = useState(siteAddress || `${siteName || 'Banjara Hills 3BHK'}, Hyderabad`)
  const [deliveryNotes, setDeliveryNotes] = useState('')
  const [checkingOut, setCheckingOut] = useState(false)
  const [priceConflict, setPriceConflict] = useState(null)
  const [unavailableConflict, setUnavailableConflict] = useState(null)
  const [latestOrder, setLatestOrder] = useState(null)
  const [requestingInstallId, setRequestingInstallId] = useState(null)
  const [installRoomOverride, setInstallRoomOverride] = useState('')

  useEffect(() => {
    if (siteAddress) setDeliveryAddress(siteAddress)
  }, [siteAddress])

  // Queries
  const { data: guide, isLoading: guideLoading } = useQuery({
    queryKey: ['materials-guide', siteId],
    queryFn: () => api.get(`/materials/wardrobe-guide?site_id=${siteId}`).then(r => r.data),
    enabled: !!siteId,
  })

  const { data: catalogData, isLoading: catalogLoading } = useQuery({
    queryKey: ['materials-products', siteId, searchQuery, categoryFilter, maxPriceFilter, inStockOnly],
    queryFn: () => {
      const params = new URLSearchParams({ site_id: String(siteId) })
      if (searchQuery.trim()) params.set('q', searchQuery.trim())
      if (categoryFilter !== 'all') params.set('category', categoryFilter)
      if (maxPriceFilter) params.set('max_price', maxPriceFilter)
      if (inStockOnly) params.set('in_stock_only', 'true')
      return api.get(`/materials/products?${params.toString()}`).then(r => r.data)
    },
    enabled: !!siteId,
  })

  const { data: cart, isLoading: cartLoading } = useQuery({
    queryKey: ['materials-cart', siteId],
    queryFn: () => api.get(`/materials/cart?site_id=${siteId}`).then(r => r.data),
    enabled: !!siteId,
  })

  const { data: orders = [], isLoading: ordersLoading } = useQuery({
    queryKey: ['materials-orders', siteId],
    queryFn: () => api.get(`/materials/orders?site_id=${siteId}`).then(r => r.data),
    enabled: !!siteId,
  })

  // Initialize default guided selections when guide loads
  useEffect(() => {
    if (!guide) return
    const bodyPool = guide.body_materials?.[bodyGroup] || []
    if (!selectedBodyId || !bodyPool.some(p => p.id === selectedBodyId)) {
      const firstAvail = bodyPool.find(p => p.in_stock) || bodyPool[0]
      if (firstAvail) {
        setSelectedBodyId(firstAvail.id)
        setBodyQty(bodyGroup === 'plywood' ? 6 : 8)
      }
    }
    const compatFinishes = (guide.finishes || []).filter(f => {
      const comp = f.specs?.compatible_with || []
      return comp.length === 0 || comp.includes(bodyGroup)
    })
    if (!selectedFinishId || !compatFinishes.some(f => f.id === selectedFinishId)) {
      const firstFin = compatFinishes.find(f => f.in_stock) || compatFinishes[0]
      if (firstFin) {
        setSelectedFinishId(firstFin.id)
        setFinishQty(firstFin.specs?.recommended_qty_wardrobe || (bodyGroup === 'plywood' ? 4 : 2))
      }
    }
    if (!selectedHandleId && guide.handles?.length) {
      setSelectedHandleId(guide.handles[0].id)
    }
    if (!selectedHingeId && guide.fittings?.hinges?.length) {
      setSelectedHingeId(guide.fittings.hinges[0].id)
    }
    if (!selectedChannelId && guide.fittings?.drawer_channels?.length) {
      setSelectedChannelId(guide.fittings.drawer_channels[0].id)
    }
  }, [guide, bodyGroup, selectedBodyId, selectedFinishId, selectedHandleId, selectedHingeId, selectedChannelId])

  const bodyOptions = useMemo(() => guide?.body_materials?.[bodyGroup] || [], [guide, bodyGroup])
  const selectedBody = bodyOptions.find(p => p.id === selectedBodyId) || bodyOptions[0] || null

  const compatibleFinishes = useMemo(() => {
    return (guide?.finishes || []).filter(f => {
      const comp = f.specs?.compatible_with || []
      return comp.length === 0 || comp.includes(bodyGroup)
    })
  }, [guide, bodyGroup])
  const selectedFinish = compatibleFinishes.find(p => p.id === selectedFinishId) || compatibleFinishes[0] || null
  const selectedHandle = (guide?.handles || []).find(h => h.id === selectedHandleId) || guide?.handles?.[0] || null
  const selectedHinge = (guide?.fittings?.hinges || []).find(h => h.id === selectedHingeId) || guide?.fittings?.hinges?.[0] || null
  const selectedChannel = (guide?.fittings?.drawer_channels || []).find(c => c.id === selectedChannelId) || guide?.fittings?.drawer_channels?.[0] || null

  const wardrobeLines = useMemo(() => {
    const lines = []
    if (selectedBody) {
      lines.push({
        step: 2,
        roleLabel: 'Body Material',
        product: selectedBody,
        quantity: Math.max(1, bodyQty),
        isEstimate: true,
        variant: `${wardrobeName} · ${wardrobeRoom}`,
      })
    }
    if (selectedFinish) {
      lines.push({
        step: 3,
        roleLabel: 'Surface Finish',
        product: selectedFinish,
        quantity: Math.max(1, finishQty),
        isEstimate: true,
        variant: `${wardrobeName} · ${selectedFinish.specs?.texture || 'Finish'}`,
      })
    }
    if (selectedHandle) {
      lines.push({
        step: 4,
        roleLabel: 'Handles',
        product: selectedHandle,
        quantity: Math.max(1, handleQty),
        isEstimate: false,
        variant: selectedHandle.specs?.finish_color || selectedHandle.name,
      })
    }
    if (includeHinges && selectedHinge) {
      lines.push({
        step: 5,
        roleLabel: 'Hinges',
        product: selectedHinge,
        quantity: Math.max(1, hingeQty),
        isEstimate: true,
        variant: selectedHinge.specs?.sold_as || selectedHinge.selling_unit,
      })
    }
    if (includeChannels && selectedChannel) {
      lines.push({
        step: 5,
        roleLabel: 'Drawer Channels',
        product: selectedChannel,
        quantity: Math.max(1, channelQty),
        isEstimate: true,
        variant: selectedChannel.specs?.sold_as || selectedChannel.selling_unit,
      })
    }
    return lines
  }, [selectedBody, bodyQty, selectedFinish, finishQty, selectedHandle, handleQty, includeHinges, selectedHinge, hingeQty, includeChannels, selectedChannel, channelQty, wardrobeName, wardrobeRoom])

  const wardrobeRunningTotalPaise = wardrobeLines.reduce(
    (sum, l) => sum + (l.product.price_paise * l.quantity),
    0
  )

  const handleAddBundleToCart = async () => {
    if (!wardrobeName.trim()) {
      toast.error('Please enter a wardrobe name')
      setWizStep(1)
      return
    }
    setAddingBundle(true)
    try {
      await api.post('/materials/cart/wardrobe-bundle', {
        site_id: siteId,
        wardrobe_name: wardrobeName.trim(),
        room: wardrobeRoom,
        lines: wardrobeLines.map(l => ({
          product_id: l.product.id,
          quantity: l.quantity,
          selected_variant: l.variant,
        })),
      })
      setClientOrderId(makeRequestId())
      await qc.invalidateQueries({ queryKey: ['materials-cart', siteId] })
      trackEvent('wardrobe_bundle_added_to_cart', { total_paise: wardrobeRunningTotalPaise })
      toast.success('Wardrobe materials added to cart!')
      setView('cart')
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not add wardrobe materials')
    } finally {
      setAddingBundle(false)
    }
  }

  const handleAddIndividual = async (prod, goToCart = false) => {
    const qty = Math.max(1, Number(cardQtyMap[prod.id] || 1))
    try {
      await api.post('/materials/cart/items', {
        site_id: siteId,
        product_id: prod.id,
        quantity: qty,
        selected_variant: prod.spec_summary,
        source_mode: 'individual',
      })
      setClientOrderId(makeRequestId())
      await qc.invalidateQueries({ queryKey: ['materials-cart', siteId] })
      trackEvent('material_added_to_cart', { sku: prod.sku, quantity: qty })
      toast.success(`Added ${qty}× ${prod.name} to cart`)
      if (goToCart) setView('cart')
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not add item')
    }
  }

  const handleUpdateCartQty = async (cartItemId, newQty) => {
    try {
      await api.patch(`/materials/cart/items/${cartItemId}`, { quantity: Math.max(0, newQty) })
      setClientOrderId(makeRequestId())
      setUnavailableConflict(null)
      setPriceConflict(null)
      await qc.invalidateQueries({ queryKey: ['materials-cart', siteId] })
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not update quantity')
    }
  }

  const handleRemoveCartItem = async (cartItemId) => {
    try {
      await api.delete(`/materials/cart/items/${cartItemId}`)
      setClientOrderId(makeRequestId())
      setUnavailableConflict(null)
      setPriceConflict(null)
      await qc.invalidateQueries({ queryKey: ['materials-cart', siteId] })
      toast('Item removed from cart')
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not remove item')
    }
  }

  const handlePlaceOrder = async (confirmPriceUpdates = false) => {
    if (checkingOut || !cart?.items?.length) return
    setCheckingOut(true)
    setPriceConflict(null)
    setUnavailableConflict(null)
    try {
      const res = await api.post('/materials/orders/checkout', {
        site_id: siteId,
        client_order_id: clientOrderId,
        expected_items: cart.items.map(i => ({
          product_id: i.product_id,
          quantity: i.quantity,
          expected_unit_price_paise: i.snapshot_unit_price_paise,
        })),
        confirm_price_updates: confirmPriceUpdates,
        delivery_address: deliveryAddress.trim() || siteName,
        delivery_notes: deliveryNotes.trim() || null,
        payment_method: 'pay_later_demo',
      })
      const placed = res.data.order
      setLatestOrder(placed)
      setInstallRoomOverride(placed.room || 'guest bedroom')
      setClientOrderId(makeRequestId())
      await qc.invalidateQueries({ queryKey: ['materials-cart', siteId] })
      await qc.invalidateQueries({ queryKey: ['materials-orders', siteId] })
      trackEvent('materials_order_placed', { order_number: placed.order_number, total_paise: placed.total_paise })
      toast.success(`Order ${placed.order_number} placed!`)
    } catch (err) {
      const detail = err.response?.data?.detail
      if (err.response?.status === 409 && detail?.code === 'PRICE_CHANGED') {
        setPriceConflict(detail)
        toast('Prices updated on server — review and confirm below.')
      } else if (err.response?.status === 409 && detail?.code === 'ITEM_UNAVAILABLE') {
        setUnavailableConflict(detail)
        toast.error('An item in your cart is unavailable.')
      } else {
        toast.error(typeof detail === 'string' ? detail : 'Checkout failed')
      }
    } finally {
      setCheckingOut(false)
    }
  }

  const handleRequestInstallation = async (order, chosenRoom) => {
    setRequestingInstallId(order.id)
    try {
      const res = await api.post(`/materials/orders/${order.id}/request-installation`, {
        room: chosenRoom || order.room || 'guest bedroom',
        notes: `Installation labour quote requested for materials order ${order.order_number}.`,
      })
      toast.success(
        res.data.already_requested
          ? 'Installation quote request is already linked!'
          : `Sent installation quote request to your supervisor for ${order.order_number}!`
      )
      await qc.invalidateQueries({ queryKey: ['materials-orders', siteId] })
      onInstallationRequested?.(res.data.change_order)
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not request installation quote')
    } finally {
      setRequestingInstallId(null)
    }
  }

  const cartCount = cart?.item_count || 0
  const products = catalogData?.products || []

  return (
    <div className="space-y-5">
      {/* Shop Header & Two Shopping Modes */}
      <div className="studio-card p-4 sm:p-5 bg-[#FFF8EA]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display font-extrabold text-xl text-[#49372B]">{L.title}</h2>
              <span className="px-2 py-0.5 rounded bg-[#FDF8EB] border border-[#F0D496] text-[#9A6210] text-[11px] font-bold">
                Demo Catalogue
              </span>
            </div>
            <p className="text-xs text-[#816D60] mt-0.5">{L.subtitle}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => { setLatestOrder(null); setView('wardrobe') }}
              className={clsx(
                'px-3.5 py-2 rounded-lg text-xs font-bold border transition-colors',
                view === 'wardrobe' ? 'bg-[#6B1D2A] border-[#6B1D2A] text-white' : 'bg-[#FBF3E4] border-[#E8D8BD] text-[#49372B] hover:border-[#C07D18]'
              )}
            >
              1. {L.modeWardrobe}
            </button>
            <button
              type="button"
              onClick={() => { setLatestOrder(null); setView('catalog') }}
              className={clsx(
                'px-3.5 py-2 rounded-lg text-xs font-bold border transition-colors',
                view === 'catalog' ? 'bg-[#6B1D2A] border-[#6B1D2A] text-white' : 'bg-[#FBF3E4] border-[#E8D8BD] text-[#49372B] hover:border-[#C07D18]'
              )}
            >
              2. {L.modeCatalog}
            </button>
            <button
              type="button"
              onClick={() => { setLatestOrder(null); setView('cart') }}
              className={clsx(
                'px-3.5 py-2 rounded-lg text-xs font-bold border inline-flex items-center gap-1.5 transition-colors',
                view === 'cart' ? 'bg-[#521520] border-[#521520] text-white' : 'bg-[#FFF8EA] border-[#E8D8BD] text-[#49372B] hover:border-[#C07D18]'
              )}
            >
              <ShoppingCart size={14} /> {L.modeCart}
              {cartCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-[#FDF8EB]0 text-white text-[10px] tabular-nums">
                  {cartCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setView('orders')}
              className={clsx(
                'px-3.5 py-2 rounded-lg text-xs font-bold border inline-flex items-center gap-1.5 transition-colors',
                view === 'orders' ? 'bg-[#521520] border-[#521520] text-white' : 'bg-[#FFF8EA] border-[#E8D8BD] text-[#49372B] hover:border-[#C07D18]'
              )}
            >
              <Package size={14} /> {L.modeOrders} ({orders.length})
            </button>
          </div>
        </div>

        {/* Separation disclaimer */}
        <div className="bg-[#FBF3E4] border border-[#E8D8BD] rounded-lg px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#816D60]">
          <Info size={14} className="text-[#6B1D2A] shrink-0 mt-0.5" />
          <span>{L.installNotIncluded}</span>
        </div>
      </div>

      {/* ================= VIEW 1: GUIDED WARDROBE BUILDER ================= */}
      {view === 'wardrobe' && (
        guideLoading || !guide ? (
          <LoadingSkeleton count={3} heightClass="h-40" />
        ) : (
          <div className="space-y-4 pb-24">
            {/* Step Progress Tabs (Clickable to jump back & edit without losing selections) */}
            <div className="studio-card p-3 bg-[#FFF8EA] flex gap-1.5 overflow-x-auto">
              {[
                { id: 1, label: '1. Name & Room' },
                { id: 2, label: '2. Body Material' },
                { id: 3, label: '3. Surface Finish' },
                { id: 4, label: '4. Handles' },
                { id: 5, label: '5. Fittings' },
                { id: 6, label: '6. Review' },
              ].map(st => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setWizStep(st.id)}
                  className={clsx(
                    'shrink-0 px-3 py-2 rounded-lg text-xs font-bold transition-colors border',
                    wizStep === st.id
                      ? 'bg-[#6B1D2A] border-[#6B1D2A] text-white'
                      : st.id < wizStep
                      ? 'bg-[#FDF3F4] border-[#E8D8BD] text-[#6B1D2A]'
                      : 'bg-[#FBF3E4] border-[#E8D8BD] text-[#816D60]'
                  )}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="studio-card p-5 bg-[#FFF8EA] space-y-5">
              {/* Step 1: Name & Room */}
              {wizStep === 1 && (
                <div className="space-y-4">
                  <div>
                    <h3 className="font-display font-bold text-lg text-[#49372B]">
                      Name your wardrobe & choose its room
                    </h3>
                    <p className="text-xs text-[#816D60] mt-0.5">
                      We will suggest editable material estimates tailored to this wardrobe (almirah / almara).
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="wardrobe-name-input" className="block text-xs font-bold text-[#49372B] mb-1.5">
                        Wardrobe Name
                      </label>
                      <input
                        id="wardrobe-name-input"
                        type="text"
                        value={wardrobeName}
                        onChange={e => setWardrobeName(e.target.value)}
                        placeholder="e.g. Guest Bedroom Wardrobe"
                        className="w-full h-11 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] px-3.5 text-sm font-semibold text-[#49372B] focus:outline-none focus:border-[#6B1D2A]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#49372B] mb-1.5">Room</label>
                      <div className="grid grid-cols-2 gap-2">
                        {(guide.rooms || ['guest bedroom', 'master bedroom', 'kids room', 'study room']).map(rm => (
                          <button
                            key={rm}
                            type="button"
                            onClick={() => setWardrobeRoom(rm)}
                            className={clsx(
                              'h-11 px-3 rounded-lg border text-xs font-bold capitalize text-left transition-colors',
                              wardrobeRoom === rm
                                ? 'bg-[#6B1D2A] border-[#6B1D2A] text-white'
                                : 'bg-[#FBF3E4] border-[#E8D8BD] text-[#49372B] hover:border-[#C07D18]'
                            )}
                          >
                            {rm}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 2: Body Material (Plywood vs Solid Wood) */}
              {wizStep === 2 && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display font-bold text-lg text-[#49372B]">Choose Body Material</h3>
                      <p className="text-xs text-[#816D60]">Select plywood sheets or solid wood planks with clear dimensions & demo pricing.</p>
                    </div>
                    <div className="inline-flex bg-[#F3E3C3] p-1 rounded-lg border border-[#E8D8BD]">
                      {[
                        { id: 'plywood', label: 'Plywood (per sheet)' },
                        { id: 'solid_wood', label: 'Solid Wood (per plank)' },
                      ].map(tab => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setBodyGroup(tab.id)}
                          className={clsx(
                            'px-3 py-1.5 rounded-md text-xs font-bold transition-colors',
                            bodyGroup === tab.id ? 'bg-[#6B1D2A] text-white' : 'text-[#816D60] hover:text-[#49372B]'
                          )}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                    {bodyOptions.map(p => {
                      const active = selectedBody?.id === p.id
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={!p.in_stock}
                          onClick={() => setSelectedBodyId(p.id)}
                          className={clsx(
                            'rounded-xl border text-left overflow-hidden flex flex-col transition-colors bg-[#FFF8EA] disabled:opacity-50',
                            active ? 'border-[#6B1D2A] ring-2 ring-[#C07D18]/25' : 'border-[#E8D8BD] hover:border-[#C07D18]'
                          )}
                        >
                          <img src={p.image_url} alt={p.name} className="w-full h-32 object-cover border-b border-[#E8D8BD]" />
                          <div className="p-3.5 space-y-1.5 flex-1 flex flex-col justify-between">
                            <div>
                              <div className="flex items-start justify-between gap-1">
                                <p className="font-bold text-sm text-[#49372B]">{p.name}</p>
                                {active && <Check size={16} className="text-[#6B1D2A] shrink-0" />}
                              </div>
                              <p className="text-xs text-[#816D60] mt-1">{p.spec_summary}</p>
                              {p.specs?.thickness && (
                                <p className="text-[11px] font-semibold text-[#49372B] mt-1">
                                  Sheet: {p.specs.sheet_size} · Thickness: {p.specs.thickness}
                                </p>
                              )}
                              {p.specs?.wood_type && (
                                <p className="text-[11px] font-semibold text-[#49372B] mt-1">
                                  Wood: {p.specs.wood_type} · {p.specs.dimensions}
                                </p>
                              )}
                            </div>
                            <div className="pt-2 border-t border-[#E8D8BD] flex items-center justify-between">
                              <span className="font-extrabold font-display text-base text-[#6B1D2A] tabular-nums">
                                {formatINR(p.price)} <span className="text-xs font-normal text-[#816D60]">{p.selling_unit}</span>
                              </span>
                              <span className="text-[10px] font-bold text-[#9A6210] bg-[#FDF8EB] px-1.5 py-0.5 rounded">Demo Price</span>
                            </div>
                          </div>
                        </button>
                      )
                    })}
                  </div>

                  {selectedBody && (
                    <div className="bg-[#FBF3E4] border border-[#E8D8BD] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-[#49372B]">
                          Estimated {selectedBody.unit_label_short}s needed
                          <span className="ml-2 px-2 py-0.5 rounded bg-[#FDF8EB] border border-[#F0D496] text-[10px] font-bold text-[#9A6210]">
                            Editable Estimate
                          </span>
                        </p>
                        <p className="text-[11px] text-[#816D60] mt-0.5">Adjust based on your carpenter&apos;s measurement.</p>
                      </div>
                      <QtyStepper value={bodyQty} onChange={setBodyQty} unit={selectedBody.unit_label_short} />
                    </div>
                  )}
                </div>
              )}

              {/* Step 3: Surface Finish (Compatible with Selected Material + Texture/Color Preview) */}
              {wizStep === 3 && (
                <div className="space-y-4">
                  <div>
                    <h3 className="font-display font-bold text-lg text-[#49372B]">
                      Choose Surface Finish ({bodyGroup === 'plywood' ? 'For Plywood' : 'For Solid Wood'})
                    </h3>
                    <p className="text-xs text-[#816D60]">Only finishes compatible with your chosen body material are shown.</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                    {compatibleFinishes.map(f => {
                      const active = selectedFinish?.id === f.id
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setSelectedFinishId(f.id)}
                          className={clsx(
                            'rounded-xl border text-left overflow-hidden flex flex-col transition-colors bg-[#FFF8EA]',
                            active ? 'border-[#6B1D2A] ring-2 ring-[#C07D18]/25' : 'border-[#E8D8BD] hover:border-[#C07D18]'
                          )}
                        >
                          <img src={f.image_url} alt={f.name} className="w-full h-32 object-cover border-b border-[#E8D8BD]" />
                          <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                            <div>
                              <div className="flex items-start justify-between gap-1">
                                <p className="font-bold text-sm text-[#49372B]">{f.name}</p>
                                {active && <Check size={16} className="text-[#6B1D2A] shrink-0" />}
                              </div>
                              <div className="flex items-center gap-2 mt-1.5">
                                {f.specs?.color_hex && (
                                  <span
                                    style={{ backgroundColor: f.specs.color_hex }}
                                    className="w-5 h-5 rounded border border-[#E8D8BD] shrink-0"
                                  />
                                )}
                                <span className="text-xs text-[#816D60]">{f.specs?.texture || f.spec_summary}</span>
                              </div>
                            </div>
                            <div className="pt-2 border-t border-[#E8D8BD] flex items-center justify-between">
                              <span className="font-extrabold font-display text-base text-[#6B1D2A] tabular-nums">
                                {formatINR(f.price)} <span className="text-xs font-normal text-[#816D60]">{f.selling_unit}</span>
                              </span>
                            </div>
                          </div>
                        </button>
                      )
                    })}
                  </div>

                  {selectedFinish && (
                    <div className="bg-[#FBF3E4] border border-[#E8D8BD] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-[#49372B]">
                          Estimated finish quantity
                          <span className="ml-2 px-2 py-0.5 rounded bg-[#FDF8EB] border border-[#F0D496] text-[10px] font-bold text-[#9A6210]">
                            Editable Estimate
                          </span>
                        </p>
                      </div>
                      <QtyStepper value={finishQty} onChange={setFinishQty} unit={selectedFinish.unit_label_short} />
                    </div>
                  )}
                </div>
              )}

              {/* Step 4: Handles (With Close-Up Preview) */}
              {wizStep === 4 && (
                <div className="space-y-4">
                  <div>
                    <h3 className="font-display font-bold text-lg text-[#49372B]">Choose Handles & Quantity</h3>
                    <p className="text-xs text-[#816D60]">Compare close-up profile views and finish tones.</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {(guide.handles || []).map(h => {
                      const active = selectedHandle?.id === h.id
                      return (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => setSelectedHandleId(h.id)}
                          className={clsx(
                            'rounded-xl border text-left overflow-hidden flex flex-col transition-colors bg-[#FFF8EA]',
                            active ? 'border-[#6B1D2A] ring-2 ring-[#C07D18]/25' : 'border-[#E8D8BD] hover:border-[#C07D18]'
                          )}
                        >
                          <img src={h.image_url} alt={h.name} className="w-full h-36 object-cover border-b border-[#E8D8BD]" />
                          <div className="p-3 space-y-1.5 flex-1 flex flex-col justify-between">
                            <div>
                              <div className="flex items-start justify-between gap-1">
                                <p className="font-bold text-xs text-[#49372B]">{h.name}</p>
                                {active && <Check size={15} className="text-[#6B1D2A] shrink-0" />}
                              </div>
                              <p className="text-[11px] text-[#816D60] mt-0.5">{h.spec_summary}</p>
                            </div>
                            <p className="font-extrabold font-display text-sm text-[#6B1D2A] tabular-nums pt-2 border-t border-[#E8D8BD]">
                              {formatINR(h.price)} <span className="text-[11px] font-normal text-[#816D60]">{h.selling_unit}</span>
                            </p>
                          </div>
                        </button>
                      )
                    })}
                  </div>

                  {selectedHandle && (
                    <div className="bg-[#FBF3E4] border border-[#E8D8BD] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-[#49372B]">Number of Handles</p>
                        <p className="text-[11px] text-[#816D60]">Sold per piece ({formatINR(selectedHandle.price)} each)</p>
                      </div>
                      <QtyStepper value={handleQty} onChange={setHandleQty} unit="piece" />
                    </div>
                  )}
                </div>
              )}

              {/* Step 5: Optional Fittings (Hinges in pairs, Drawer Channels in pairs/sets) */}
              {wizStep === 5 && (
                <div className="space-y-5">
                  <div>
                    <h3 className="font-display font-bold text-lg text-[#49372B]">Optional Fittings — Hinges & Drawer Channels</h3>
                    <p className="text-xs text-[#816D60]">Selling units (per pair or per set) are clearly marked on each fitting.</p>
                  </div>

                  {/* Hinges */}
                  <div className="border border-[#E8D8BD] rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={includeHinges}
                          onChange={e => setIncludeHinges(e.target.checked)}
                          className="rounded border-[#E8D8BD] text-[#6B1D2A] focus:ring-[#C07D18]"
                        />
                        <span className="text-sm font-bold text-[#49372B]">Include Door Hinges</span>
                      </label>
                      {includeHinges && selectedHinge && (
                        <QtyStepper value={hingeQty} onChange={setHingeQty} unit={selectedHinge.unit_label_short} />
                      )}
                    </div>
                    {includeHinges && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {(guide.fittings?.hinges || []).map(h => {
                          const active = selectedHinge?.id === h.id
                          return (
                            <button
                              key={h.id}
                              type="button"
                              onClick={() => setSelectedHingeId(h.id)}
                              className={clsx(
                                'p-3 rounded-xl border text-left flex items-center gap-3 bg-[#FFF8EA]',
                                active ? 'border-[#6B1D2A] ring-1 ring-[#C07D18]' : 'border-[#E8D8BD]'
                              )}
                            >
                              <img src={h.image_url} alt={h.name} className="w-16 h-16 rounded-lg object-cover border border-[#E8D8BD] shrink-0" />
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold text-[#49372B]">{h.name}</p>
                                <p className="text-[11px] text-[#816D60]">{h.spec_summary}</p>
                                <p className="text-xs font-extrabold text-[#6B1D2A] mt-1 tabular-nums">
                                  {formatINR(h.price)} <span className="font-semibold text-[#9A6210]">({h.selling_unit})</span>
                                </p>
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  {/* Drawer Channels */}
                  <div className="border border-[#E8D8BD] rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={includeChannels}
                          onChange={e => setIncludeChannels(e.target.checked)}
                          className="rounded border-[#E8D8BD] text-[#6B1D2A] focus:ring-[#C07D18]"
                        />
                        <span className="text-sm font-bold text-[#49372B]">Include Drawer Channels</span>
                      </label>
                      {includeChannels && selectedChannel && (
                        <QtyStepper value={channelQty} onChange={setChannelQty} unit={selectedChannel.unit_label_short} />
                      )}
                    </div>
                    {includeChannels && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {(guide.fittings?.drawer_channels || []).map(c => {
                          const active = selectedChannel?.id === c.id
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setSelectedChannelId(c.id)}
                              className={clsx(
                                'p-3 rounded-xl border text-left flex items-center gap-3 bg-[#FFF8EA]',
                                active ? 'border-[#6B1D2A] ring-1 ring-[#C07D18]' : 'border-[#E8D8BD]'
                              )}
                            >
                              <img src={c.image_url} alt={c.name} className="w-16 h-16 rounded-lg object-cover border border-[#E8D8BD] shrink-0" />
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold text-[#49372B]">{c.name}</p>
                                <p className="text-[11px] text-[#816D60]">{c.spec_summary}</p>
                                <p className="text-xs font-extrabold text-[#6B1D2A] mt-1 tabular-nums">
                                  {formatINR(c.price)} <span className="font-semibold text-[#9A6210]">({c.selling_unit})</span>
                                </p>
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Step 6: Complete Itemised Review */}
              {wizStep === 6 && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display font-bold text-lg text-[#49372B]">
                        Itemised Review — {wardrobeName}
                      </h3>
                      <p className="text-xs text-[#816D60] capitalize">
                        Room: {wardrobeRoom} · Site: {siteName}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded bg-[#FDF8EB] border border-[#F0D496] text-xs font-bold text-[#9A6210]">
                      Demo Prices · Installation Excluded
                    </span>
                  </div>

                  <div className="divide-y divide-[#E8D8BD] border border-[#E8D8BD] rounded-xl overflow-hidden">
                    {wardrobeLines.map((line, idx) => (
                      <div key={idx} className="p-3.5 bg-[#FFF8EA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <img src={line.product.image_url} alt={line.product.name} className="w-14 h-14 rounded-lg object-cover border border-[#E8D8BD] shrink-0" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[10px] font-bold uppercase text-[#816D60]">{line.roleLabel}</span>
                              {line.isEstimate && (
                                <span className="text-[10px] font-bold text-[#9A6210] bg-[#FDF8EB] px-1.5 py-0.5 rounded">Editable Estimate</span>
                              )}
                            </div>
                            <p className="font-bold text-sm text-[#49372B]">{line.product.name}</p>
                            <p className="text-xs text-[#816D60]">
                              {formatINR(line.product.price)} {line.product.selling_unit} × {line.quantity}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3">
                          <button
                            type="button"
                            onClick={() => setWizStep(line.step)}
                            className="text-xs font-semibold text-[#6B1D2A] hover:underline"
                          >
                            Change
                          </button>
                          <span className="font-extrabold font-display text-base text-[#49372B] tabular-nums">
                            {formatINRPaise(line.product.price_paise * line.quantity)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="bg-[#FBF3E4] border border-[#E8D8BD] rounded-xl p-4 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-[#49372B] uppercase">Estimated Materials Total</p>
                      <p className="text-[11px] text-[#816D60]">Installation labour quoted separately by your supervisor</p>
                    </div>
                    <span className="text-2xl font-extrabold font-display text-[#6B1D2A] tabular-nums">
                      {formatINRPaise(wardrobeRunningTotalPaise)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddBundleToCart}
                    disabled={addingBundle || wardrobeLines.length === 0}
                    className="tap-target w-full rounded-xl bg-[#6B1D2A] hover:bg-[#521520] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-action disabled:opacity-50"
                  >
                    <ShoppingCart size={17} /> {addingBundle ? 'Adding to cart…' : L.addBundleToCart}
                  </button>
                </div>
              )}

              {/* Step Back / Next Navigation */}
              <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#E8D8BD]">
                <button
                  type="button"
                  onClick={() => setWizStep(s => Math.max(1, s - 1))}
                  disabled={wizStep === 1}
                  className="tap-target px-4 rounded-lg border border-[#E8D8BD] bg-[#FFF8EA] text-xs font-bold text-[#49372B] inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  <ArrowLeft size={14} /> Back
                </button>
                {wizStep < 6 && (
                  <button
                    type="button"
                    onClick={() => setWizStep(s => Math.min(6, s + 1))}
                    className="tap-target px-5 rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    Next Step <ArrowRight size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* Sticky Thumb-Reach Running Total Bar */}
            {wizStep < 6 && (
              <div className="fixed bottom-16 lg:bottom-4 left-4 right-4 lg:left-[272px] lg:right-8 z-20 max-w-4xl mx-auto">
                <div className="bg-[#521520] text-white rounded-xl px-4 py-3 shadow-elevated flex items-center justify-between gap-3 border border-[#C07D18]/50">
                  <div>
                    <p className="text-[11px] text-[#F3E3C3] font-semibold">
                      {wardrobeName} ({wardrobeRoom})
                    </p>
                    <p className="text-lg font-extrabold font-display tabular-nums">
                      {formatINRPaise(wardrobeRunningTotalPaise)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWizStep(6)}
                    className="tap-target px-4 rounded-lg bg-[#C07D18] hover:bg-[#A66A12] text-white text-xs font-bold shrink-0"
                  >
                    {L.reviewSelections}
                  </button>
                </div>
              </div>
            )}
          </div>
        )
      )}

      {/* ================= VIEW 2: SHOP INDIVIDUAL ITEMS ================= */}
      {view === 'catalog' && (
        <div className="space-y-4">
          <div className="studio-card p-4 bg-[#FFF8EA] space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <div className="md:col-span-6 relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#816D60]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder='Search "matte black handle", "plywood", "wardrobe", "almirah", "almara"...'
                  className="w-full h-11 pl-9 pr-3 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] text-sm text-[#49372B] placeholder:text-[#816D60]"
                />
              </div>
              <div className="md:col-span-3">
                <select
                  value={maxPriceFilter}
                  onChange={e => setMaxPriceFilter(e.target.value)}
                  className="w-full h-11 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] px-3 text-xs font-semibold text-[#49372B]"
                >
                  <option value="">Any Price</option>
                  <option value="500">Under ₹500</option>
                  <option value="2000">Under ₹2,000</option>
                  <option value="3000">Under ₹3,000</option>
                </select>
              </div>
              <label className="md:col-span-3 h-11 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] px-3 flex items-center gap-2 text-xs font-semibold text-[#49372B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={e => setInStockOnly(e.target.checked)}
                  className="rounded border-[#E8D8BD] text-[#6B1D2A]"
                />
                In stock only
              </label>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {CATEGORIES.map(c => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategoryFilter(c.id)}
                  className={clsx(
                    'shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors',
                    categoryFilter === c.id
                      ? 'bg-[#6B1D2A] border-[#6B1D2A] text-white'
                      : 'bg-[#FFF8EA] border-[#E8D8BD] text-[#816D60] hover:text-[#49372B]'
                  )}
                >
                  {c.label}
                </button>
              ))}
            </div>

            {catalogData?.recognized_wardrobe_intent && (
              <div className="bg-[#FDF3F4] border border-[#E8D8BD] rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#6B1D2A] flex items-center gap-1.5">
                  <Sparkles size={14} /> Showing wardrobe / almirah / almara materials. Want a guided step-by-step build?
                </span>
                <button
                  type="button"
                  onClick={() => setView('wardrobe')}
                  className="px-3 py-1.5 rounded-lg bg-[#6B1D2A] text-white font-bold text-xs"
                >
                  Open Wardrobe Builder
                </button>
              </div>
            )}
          </div>

          {catalogLoading ? (
            <LoadingSkeleton count={6} heightClass="h-56" gridClass="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" />
          ) : products.length === 0 ? (
            <EmptyState
              icon={SlidersHorizontal}
              title="No matching materials found"
              description="Try clearing your search or price filters."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {products.map(prod => {
                const qty = cardQtyMap[prod.id] || 1
                return (
                  <div key={prod.id} className="group studio-card bg-[#FFF8EA] overflow-hidden flex flex-col justify-between transition-all hover:shadow-elevated hover:border-[#C07D18]/70">
                    <div>
                      <div className="relative bg-[#F3E3C3] border-b border-[#E8D8BD] overflow-hidden">
                        <img src={prod.image_url} alt={prod.name} className="w-full h-44 object-cover group-hover:scale-105 transition-transform duration-300" />
                        <span className={clsx(
                          'absolute top-2.5 right-2.5 px-2 py-0.5 rounded text-[10px] font-bold border',
                          prod.in_stock
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-red-50 border-red-200 text-red-800'
                        )}>
                          {prod.in_stock ? `In Stock (${prod.stock_qty})` : 'Out of Stock'}
                        </span>
                      </div>

                      <div className="p-4 space-y-1.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-bold uppercase text-[#816D60]">{prod.category.replace('_', ' ')}</span>
                          <span className="text-[10px] font-bold text-[#9A6210] bg-[#FDF8EB] px-1.5 py-0.5 rounded">Demo Price</span>
                        </div>
                        <h3 className="font-display font-bold text-base text-[#49372B] leading-snug">{prod.name}</h3>
                        <p className="text-xs text-[#816D60]">{prod.spec_summary}</p>
                      </div>
                    </div>

                    <div className="p-4 pt-2 border-t border-[#E8D8BD] space-y-3">
                      <div className="flex items-baseline justify-between">
                        <span className="text-xl font-extrabold font-display text-[#49372B] tabular-nums">
                          {formatINR(prod.price)}
                        </span>
                        <span className="text-xs font-semibold text-[#816D60]">{prod.selling_unit}</span>
                      </div>

                      {prod.in_stock ? (
                        <div className="flex items-center gap-2">
                          <QtyStepper
                            value={qty}
                            max={prod.stock_qty}
                            onChange={(v) => setCardQtyMap(prev => ({ ...prev, [prod.id]: v }))}
                          />
                          <button
                            type="button"
                            onClick={() => handleAddIndividual(prod, false)}
                            className="flex-1 tap-target rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white text-xs font-bold px-3"
                          >
                            Add to Cart
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAddIndividual(prod, true)}
                            className="tap-target rounded-lg bg-[#49372B] hover:bg-[#521520] text-white text-xs font-bold px-3 transition-colors"
                          >
                            Buy Now
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="w-full tap-target rounded-lg bg-neutral-100 border border-[#E8D8BD] text-[#816D60] text-xs font-bold cursor-not-allowed"
                        >
                          Currently Unavailable
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= VIEW 3: CART & CHECKOUT ================= */}
      {view === 'cart' && (
        latestOrder ? (
          <OrderReceiptCard
            order={latestOrder}
            L={L}
            installRoom={installRoomOverride}
            onChangeInstallRoom={setInstallRoomOverride}
            requesting={requestingInstallId === latestOrder.id}
            onRequestInstall={() => handleRequestInstallation(latestOrder, installRoomOverride)}
            onViewOrders={() => setView('orders')}
          />
        ) : cartLoading ? (
          <LoadingSkeleton count={2} />
        ) : !cart?.items?.length ? (
          <EmptyState
            icon={ShoppingCart}
            title="Your materials cart is empty"
            description="Build a guided wardrobe or browse individual plywood, laminates, handles, hinges, and channels."
            action={
              <div className="flex flex-wrap gap-2 justify-center">
                <button type="button" onClick={() => setView('wardrobe')} className="px-4 py-2 rounded-lg bg-[#6B1D2A] text-white text-xs font-bold">
                  {L.modeWardrobe}
                </button>
                <button type="button" onClick={() => setView('catalog')} className="px-4 py-2 rounded-lg bg-[#FFF8EA] border border-[#E8D8BD] text-[#49372B] text-xs font-bold">
                  {L.modeCatalog}
                </button>
              </div>
            }
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-3">
              {/* Recovery Banner: Unavailable Item */}
              {unavailableConflict && (
                <div className="bg-red-50 border border-red-300 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle size={18} className="text-red-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-red-900">Item Unavailable at Checkout</p>
                      <p className="text-xs text-red-800 mt-0.5">{unavailableConflict.message}</p>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {unavailableConflict.unavailable_items?.map(u => (
                      <div key={u.cart_item_id} className="bg-[#FFF8EA] border border-red-200 rounded-lg p-2.5 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-bold text-[#49372B]">{u.product_name}</span>
                          <span className="text-red-700 ml-2">({u.reason})</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveCartItem(u.cart_item_id)}
                          className="px-2.5 py-1 rounded bg-red-700 text-white font-bold"
                        >
                          Remove Item
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Recovery Banner: Price Changed */}
              {priceConflict && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle size={18} className="text-amber-800 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-amber-950">Price Changed — Confirmation Required</p>
                      <p className="text-xs text-amber-900 mt-0.5">{priceConflict.message}</p>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {priceConflict.price_changes?.map(pc => (
                      <div key={pc.product_id} className="bg-[#FFF8EA] border border-amber-200 rounded-lg p-2.5 flex items-center justify-between text-xs">
                        <span className="font-bold text-[#49372B]">{pc.product_name} (×{pc.quantity})</span>
                        <span className="tabular-nums">
                          <span className="line-through text-red-700 mr-2">{formatINR(pc.old_price)}</span>
                          <strong className="text-emerald-700">{formatINR(pc.new_price)}</strong>
                        </span>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => handlePlaceOrder(true)}
                    disabled={checkingOut}
                    className="tap-target w-full rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white font-bold text-xs"
                  >
                    Accept Updated Prices & {L.placeOrder}
                  </button>
                </div>
              )}

              <div className="studio-card bg-[#FFF8EA] divide-y divide-[#E8D8BD] overflow-hidden">
                {cart.items.map(item => (
                  <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <img src={item.image_url} alt={item.product_name} className="w-16 h-16 rounded-lg object-cover border border-[#E8D8BD] shrink-0" />
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-[#49372B]">{item.product_name}</p>
                        <p className="text-xs text-[#816D60] truncate">{item.selected_variant || item.spec_summary}</p>
                        <p className="text-xs font-semibold text-[#6B1D2A] mt-1 tabular-nums">
                          {formatINR(item.unit_price)} {item.selling_unit}
                        </p>
                        {!item.available && (
                          <span className="inline-block mt-1 px-2 py-0.5 rounded bg-red-50 border border-red-200 text-red-700 text-[10px] font-bold">
                            Unavailable ({item.stock_qty} left)
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3">
                      <QtyStepper
                        value={item.quantity}
                        max={Math.max(item.quantity, item.stock_qty || 1)}
                        onChange={(v) => handleUpdateCartQty(item.id, v)}
                      />
                      <span className="font-extrabold font-display text-base text-[#49372B] tabular-nums min-w-[76px] text-right">
                        {formatINR(item.line_total)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveCartItem(item.id)}
                        aria-label={`Remove ${item.product_name}`}
                        className="p-2 rounded-lg text-red-700 hover:bg-red-50"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Checkout Summary Card */}
            <div className="lg:col-span-5 studio-card p-5 bg-[#FFF8EA] space-y-4">
              <h3 className="font-display font-bold text-base text-[#49372B]">Checkout & Delivery Review</h3>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-[#49372B] mb-1">Project Site</label>
                  <input
                    type="text"
                    readOnly
                    value={siteName || ''}
                    className="w-full h-10 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] px-3 font-semibold text-[#49372B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#49372B] mb-1">Site Delivery Address</label>
                  <input
                    type="text"
                    value={deliveryAddress}
                    onChange={e => setDeliveryAddress(e.target.value)}
                    className="w-full h-10 rounded-lg border border-[#E8D8BD] bg-[#FFF8EA] px-3 text-[#49372B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#49372B] mb-1">Delivery / Gate Note (optional)</label>
                  <input
                    type="text"
                    value={deliveryNotes}
                    onChange={e => setDeliveryNotes(e.target.value)}
                    placeholder="e.g. Call site supervisor Ravi on arrival"
                    className="w-full h-10 rounded-lg border border-[#E8D8BD] bg-[#FFF8EA] px-3 text-[#49372B]"
                  />
                </div>
              </div>

              <div className="border-t border-[#E8D8BD] pt-3 space-y-2 text-xs">
                <div className="flex justify-between text-[#816D60]">
                  <span>Materials Subtotal</span>
                  <span className="font-bold text-[#49372B] tabular-nums">{formatINR(cart.materials_subtotal)}</span>
                </div>
                <div className="flex justify-between text-[#816D60]">
                  <span>Demo Delivery & Handling</span>
                  <span className="font-semibold text-[#49372B] tabular-nums">{formatINR(cart.delivery_charge)}</span>
                </div>
                <div className="flex justify-between text-[#816D60]">
                  <span>Carpentry / Site Installation</span>
                  <span className="font-semibold text-[#9A6210]">Not included (quote separately)</span>
                </div>
                <div className="flex justify-between items-baseline pt-2 border-t border-[#E8D8BD]">
                  <span className="font-bold text-sm text-[#49372B]">Order Total</span>
                  <span className="text-2xl font-extrabold font-display text-[#6B1D2A] tabular-nums">
                    {formatINR(cart.total)}
                  </span>
                </div>
              </div>

              <div className="bg-[#FBF3E4] border border-[#E8D8BD] rounded-lg p-3 text-xs flex items-center justify-between">
                <span className="font-semibold text-[#816D60]">Payment Method</span>
                <span className="font-bold text-[#49372B]">{L.payLater}</span>
              </div>

              <button
                type="button"
                onClick={() => handlePlaceOrder(false)}
                disabled={checkingOut}
                className="tap-target w-full rounded-xl bg-[#6B1D2A] hover:bg-[#521520] text-white font-bold text-sm shadow-action disabled:opacity-50"
              >
                {checkingOut ? 'Verifying prices & placing order…' : L.placeOrder}
              </button>
            </div>
          </div>
        )
      )}

      {/* ================= VIEW 4: MY ORDERS ================= */}
      {view === 'orders' && (
        ordersLoading ? (
          <LoadingSkeleton count={2} />
        ) : orders.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No materials orders yet"
            description="Build a wardrobe or buy individual materials to place your first demo order."
          />
        ) : (
          <div className="space-y-4">
            {orders.map(order => (
              <OrderReceiptCard
                key={order.id}
                order={order}
                L={L}
                installRoom={order.room || 'guest bedroom'}
                requesting={requestingInstallId === order.id}
                onRequestInstall={(chosenRoom) => handleRequestInstallation(order, chosenRoom)}
              />
            ))}
          </div>
        )
      )}
    </div>
  )
}

function QtyStepper({ value, onChange, unit, max = 500 }) {
  return (
    <div className="inline-flex items-center gap-1.5 bg-[#FBF3E4] border border-[#E8D8BD] rounded-lg p-1">
      <button
        type="button"
        onClick={() => onChange(Math.max(1, value - 1))}
        aria-label="Decrease quantity"
        className="w-8 h-8 rounded bg-[#FFF8EA] border border-[#E8D8BD] flex items-center justify-center text-[#49372B] hover:bg-[#F3E3C3]"
      >
        <Minus size={14} />
      </button>
      <span className="px-2 text-xs font-extrabold text-[#49372B] tabular-nums min-w-[28px] text-center">
        {value}{unit ? ` ${unit}` : ''}
      </span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        aria-label="Increase quantity"
        className="w-8 h-8 rounded bg-[#FFF8EA] border border-[#E8D8BD] flex items-center justify-center text-[#49372B] hover:bg-[#F3E3C3]"
      >
        <Plus size={14} />
      </button>
    </div>
  )
}

function OrderReceiptCard({ order, L, installRoom = 'guest bedroom', onChangeInstallRoom, requesting, onRequestInstall, onViewOrders }) {
  const [room, setRoom] = useState(order.room || installRoom || 'guest bedroom')

  return (
    <div className="studio-card p-5 bg-[#FFF8EA] space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#E8D8BD]">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-xs">
              <CheckCircle2 size={15} /> {L.orderConfirmed}
            </span>
            <span className="px-2 py-0.5 rounded bg-[#F3E3C3] border border-[#E8D8BD] text-xs font-extrabold text-[#49372B] tabular-nums">
              {order.order_number}
            </span>
          </div>
          <p className="text-xs text-[#816D60] mt-1">
            {formatDateTime(order.created_at)} · {order.payment_label || L.payLater}
            {order.room ? ` · Room: ${order.room}` : ''}
          </p>
        </div>

        <div className="text-right">
          <span className="text-xs text-[#816D60] block">Order Total</span>
          <span className="text-xl font-extrabold font-display text-[#49372B] tabular-nums">
            {formatINR(order.total)}
          </span>
        </div>
      </div>

      <div className="divide-y divide-[#E8D8BD] border border-[#E8D8BD] rounded-lg overflow-hidden text-xs">
        {order.items?.map(it => (
          <div key={it.id} className="p-3 flex items-center justify-between gap-2 bg-[#FBF3E4]">
            <div>
              <p className="font-bold text-[#49372B]">{it.product_name}</p>
              <p className="text-[#816D60]">
                {it.quantity} × {formatINR(it.unit_price)} ({it.selling_unit})
              </p>
            </div>
            <span className="font-bold text-[#49372B] tabular-nums">{formatINR(it.line_total)}</span>
          </div>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        {order.linked_change_order_id ? (
          <div className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#FDF3F4] border border-[#E8D8BD] text-xs font-semibold text-[#6B1D2A]">
            <Wrench size={14} />
            <span>
              Installation Quote Linked (#CO-{order.linked_change_order_id} · Status: {order.linked_change_order_status || 'requested'})
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={room}
              onChange={e => { setRoom(e.target.value); onChangeInstallRoom?.(e.target.value) }}
              aria-label="Room for installation"
              className="h-10 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] px-2.5 text-xs font-semibold text-[#49372B] capitalize"
            >
              {['guest bedroom', 'master bedroom', 'kids room', 'study room', 'living room', 'kitchen'].map(r => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onRequestInstall?.(room)}
              disabled={requesting}
              className="tap-target px-4 rounded-lg bg-[#C07D18] hover:bg-[#A66A12] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Wrench size={14} /> {requesting ? 'Sending…' : L.requestInstall}
            </button>
          </div>
        )}

        {onViewOrders && (
          <button
            type="button"
            onClick={onViewOrders}
            className="text-xs font-bold text-[#6B1D2A] hover:underline self-start sm:self-center"
          >
            View All Orders →
          </button>
        )}
      </div>
    </div>
  )
}
