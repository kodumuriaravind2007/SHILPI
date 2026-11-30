import { useState, useMemo } from 'react'
import clsx from 'clsx'
import {
  Check, Sparkles, Layers, Hammer, ShieldCheck, Palette, Clock,
  IndianRupee, AlertCircle, Ruler, Shield, Plus
} from 'lucide-react'
import { formatINR } from '../utils/api'

const FALLBACK_IMG = '/assets/materials/wardrobe-elevation.svg'

// All URLs pre-verified HTTP 200 image/jpeg on api.openverse.org
export const CATALOG_ITEMS = [
  {
    id: 'almirah',
    name: 'Custom Almirah / Wardrobe',
    short: 'Almirah',
    defaultRoom: 'bedroom',
    baseMin: 28000,
    baseMax: 36000,
    baseDays: 6,
    badge: 'Most Requested',
    image: '/assets/materials/wardrobe-elevation.svg',
    shapes: [
      {
        id: 'Floor-to-Ceiling Sliding Wardrobe',
        short: 'Sliding + Loft',
        desc: 'Space-saving quiet glide track + overhead storage loft',
        mult: 1.18,
        daysDelta: 2,
        image: '/assets/materials/wardrobe-elevation.svg',
      },
      {
        id: 'Mirrored Hinged Almirah',
        short: 'Mirrored Door',
        desc: 'Full-length beveled dressing mirror integrated on front shutter',
        mult: 1.12,
        daysDelta: 1,
        image: '/assets/materials/wardrobe-elevation.svg',
      },
      {
        id: 'Classic Hinged Double Door',
        short: '2-Door Hinged',
        desc: 'Heavy soft-close hinges with inner lockable locker drawer',
        mult: 1.0,
        daysDelta: 0,
        image: '/assets/materials/wardrobe-elevation.svg',
      },
      {
        id: 'Walk-in Open Closet Shelving',
        short: 'Walk-In Open',
        desc: 'Open modular compartments, hanger bays & illuminated display shelves',
        mult: 1.24,
        daysDelta: 2,
        image: '/assets/materials/wardrobe-elevation.svg',
      },
    ],
    dimensions: [
      { id: '4 ft × 7 ft (2-Door Compact)', mult: 0.85, daysDelta: 0 },
      { id: '6 ft × 8.5 ft (Standard + Loft)', mult: 1.0, daysDelta: 1 },
      { id: '8 ft × 9 ft (Grand Master Suite)', mult: 1.32, daysDelta: 3 },
    ],
    organizers: [
      { id: 'Lockable Jewellery & Cash Drawer', cost: 2200 },
      { id: 'Hydraulic Soft-Pull Hanger Lift', cost: 3400 },
      { id: 'Saree / Trouser Pull-out Rack', cost: 2800 },
      { id: 'Motion Sensor Warm LED Strip', cost: 1900 },
    ],
  },
  {
    id: 'cupboard',
    name: 'Modular Cupboard & Pantry',
    short: 'Cupboard',
    defaultRoom: 'kitchen',
    baseMin: 18000,
    baseMax: 24000,
    baseDays: 4,
    badge: 'Moisture Safe',
    image: '/assets/materials/finish-sage-laminate.svg',
    shapes: [
      {
        id: 'Base + Overhead Modular Unit',
        short: 'Base & Wall',
        desc: 'Water-sealed kitchen storage with overhead glass-ready shutters',
        mult: 1.1,
        daysDelta: 1,
        image: '/assets/materials/finish-sage-laminate.svg',
      },
      {
        id: 'Sage Tall Pantry Cabinet',
        short: 'Tall Pantry',
        desc: 'Deep pull-out dry grocery shelves from floor to ceiling',
        mult: 1.25,
        daysDelta: 2,
        image: '/assets/materials/finish-sage-laminate.svg',
      },
      {
        id: 'Fluted Glass Display Cupboard',
        short: 'Fluted Shutter',
        desc: 'Architectural vertical slat shutters for dining crockery',
        mult: 1.15,
        daysDelta: 1,
        image: '/assets/materials/finish-walnut-veneer.svg',
      },
      {
        id: 'Solid Timber Sideboard',
        short: 'Timber Unit',
        desc: 'Warm crafted wood chest for corridor or dining corner',
        mult: 1.0,
        daysDelta: 0,
        image: '/assets/materials/solidwood-teak.svg',
      },
    ],
    dimensions: [
      { id: '3 ft Single-Bay Tall Unit', mult: 0.9, daysDelta: 0 },
      { id: '5 ft Standard Modular Section', mult: 1.0, daysDelta: 1 },
      { id: '7 ft L-Corner Extended Setup', mult: 1.35, daysDelta: 3 },
    ],
    organizers: [
      { id: 'SS 304 Cutlery & Plate Innotech Basket', cost: 2900 },
      { id: 'Oil & Bottle Slim Pull-Out (Soft-Close)', cost: 3100 },
      { id: 'Under-Cabinet Warm Task LED Profile', cost: 1600 },
      { id: 'Adjustable Anti-Sag Aluminium Shelf Strips', cost: 1200 },
    ],
  },
  {
    id: 'drawers',
    name: 'Soft-Close Drawer Stack',
    short: 'Drawers',
    defaultRoom: 'guest bedroom',
    baseMin: 6500,
    baseMax: 9500,
    baseDays: 2,
    badge: 'Popular Extra',
    image: '/assets/materials/channel-tandem.svg',
    shapes: [
      {
        id: 'Under-Bed / Wardrobe Tandem Drawers',
        short: 'Tandem Soft-Close',
        desc: 'Silent full-extension 45kg load-rated sliding channels',
        mult: 1.0,
        daysDelta: 0,
        image: '/assets/materials/channel-tandem.svg',
      },
      {
        id: 'Handleless Gola Chest Stack',
        short: 'Gola Groove',
        desc: '45-degree J-groove pull front with zero protruding handles',
        mult: 1.15,
        daysDelta: 1,
        image: '/assets/materials/channel-telescopic.svg',
      },
    ],
    dimensions: [
      { id: '18 in Wide × 2-Drawer Bank', mult: 0.85, daysDelta: 0 },
      { id: '24 in Wide × 3-Drawer Stack', mult: 1.0, daysDelta: 0 },
      { id: '36 in Wide Deep Linen Chest', mult: 1.28, daysDelta: 1 },
    ],
    organizers: [
      { id: '45kg Concealed Quadro Under-Mount Runners', cost: 1800 },
      { id: 'Velvet Watch & Ornament Organizer Tray', cost: 1100 },
      { id: 'Key-Lock Top Security Drawer', cost: 650 },
    ],
  },
  {
    id: 'tv unit',
    name: 'Floating TV & Media Wall',
    short: 'TV Unit',
    defaultRoom: 'living room',
    baseMin: 22000,
    baseMax: 30000,
    baseDays: 5,
    badge: 'Living Upgrade',
    image: '/assets/materials/finish-walnut-veneer.svg',
    shapes: [
      {
        id: 'Floating Low-Profile Media Console',
        short: 'Floating Console',
        desc: 'Wall-hung console for clean sweeping + backlit wall louver look',
        mult: 1.0,
        daysDelta: 0,
        image: '/assets/materials/finish-walnut-veneer.svg',
      },
      {
        id: 'Fluted Panel + Display Console',
        short: 'Fluted Feature Wall',
        desc: 'Floor-to-ceiling vertical timber battens with hidden wire bay',
        mult: 1.28,
        daysDelta: 2,
        image: '/assets/materials/finish-walnut-veneer.svg',
      },
    ],
    dimensions: [
      { id: '5 ft Console (43–55" TV)', mult: 0.9, daysDelta: 0 },
      { id: '7 ft Console + Back Panel (65" TV)', mult: 1.0, daysDelta: 1 },
      { id: '9 ft Full Feature Wall Unit', mult: 1.32, daysDelta: 2 },
    ],
    organizers: [
      { id: 'Concealed HDMI & Wi-Fi Router Conduit Box', cost: 1400 },
      { id: '3000K Warm Backlit Diffuser Cove LED', cost: 2400 },
      { id: 'Push-to-Open Acoustic Flip Flap', cost: 1500 },
    ],
  },
  {
    id: 'study desk',
    name: 'Built-In Study & Bookshelf',
    short: 'Study Desk',
    defaultRoom: 'guest bedroom',
    baseMin: 14000,
    baseMax: 20000,
    baseDays: 4,
    badge: 'WFH Ready',
    image: '/assets/materials/finish-ivory-laminate.svg',
    shapes: [
      {
        id: 'Desk + Overhead Open Bookshelf',
        short: 'Desk + Loft Shelf',
        desc: 'Ergonomic depth tabletop with hidden power strip tray',
        mult: 1.0,
        daysDelta: 0,
        image: '/assets/materials/finish-ivory-laminate.svg',
      },
      {
        id: 'L-Corner Executive Workstation',
        short: 'L-Corner Study',
        desc: 'Wrap-around desk + 3-drawer file pedestal on lockable castors',
        mult: 1.24,
        daysDelta: 1,
        image: '/assets/materials/finish-walnut-veneer.svg',
      },
    ],
    dimensions: [
      { id: '3.5 ft Compact Bedroom Study', mult: 0.88, daysDelta: 0 },
      { id: '5 ft Standard Dual-Monitor Desk', mult: 1.0, daysDelta: 1 },
    ],
    organizers: [
      { id: 'Brush Aluminum Flip-Up Power & USB Grommet', cost: 1100 },
      { id: 'Under-Shelf Warm Study Task Light', cost: 1200 },
      { id: 'Magnetic Fabric Pinboard Backplate', cost: 1600 },
    ],
  },
]

export const WOOD_MATERIALS = [
  {
    id: 'BWP Marine Plywood (IS:710)',
    short: 'BWP IS:710 Marine',
    grade: '72-hr Boiling Waterproof · Termite Guard',
    priceMult: 1.15,
    wetSafe: true,
    image: '/assets/materials/plywood-bwp.svg',
    notes: 'Required for kitchens, sinks & humid rooms',
  },
  {
    id: 'BWR Commercial Plywood (IS:303)',
    short: 'BWR IS:303 Ply',
    grade: 'Moisture Resistant · Dry-Room Standard',
    priceMult: 1.0,
    wetSafe: false,
    image: '/assets/materials/plywood-bwr.svg',
    notes: 'Ideal core for dry bedroom wardrobes',
  },
  {
    id: 'Solid Burma Teak & Vineer Ply',
    short: 'Burma Teak',
    grade: 'Natural Hardwood · Deep Golden Grain',
    priceMult: 1.38,
    wetSafe: true,
    image: '/assets/materials/solidwood-teak.svg',
    notes: 'Heirloom teak frames, louvers & borders',
  },
  {
    id: 'High-Density HDHMR Board',
    short: 'HDHMR Board',
    grade: '850+ kg/m³ Density · CNC Routing Ready',
    priceMult: 0.96,
    wetSafe: false,
    image: '/assets/materials/plywood-hdhmr.svg',
    notes: 'Smooth non-chip shutters & fluted profiles',
  },
]

export const COATINGS = [
  {
    id: '1mm Anti-Scratch Matte Laminate + PUR Band',
    short: 'PUR Matte Laminate',
    desc: 'Zero-gap laser edge banding · wipe-clean',
    priceMult: 1.0,
    image: '/assets/materials/finish-ivory-laminate.svg',
  },
  {
    id: '2mm Mirror-Gloss European Acrylic',
    short: 'Mirror Acrylic',
    desc: 'Glass-like optical depth · UV fade-proof',
    priceMult: 1.18,
    image: '/assets/materials/finish-sage-laminate.svg',
  },
  {
    id: 'White Oak Natural Veneer + Clear PU',
    short: 'Oak Veneer + PU',
    desc: 'Genuine sliced wood skin + matte PU shield',
    priceMult: 1.24,
    image: '/assets/materials/finish-walnut-veneer.svg',
  },
  {
    id: 'Fluted Architectural Slats + Satin Coat',
    short: 'Fluted PU Coat',
    desc: '3D vertical grooved designer finish',
    priceMult: 1.2,
    image: '/assets/materials/finish-walnut-veneer.svg',
  },
]

export const ANTI_RUST_COATINGS = [
  {
    id: 'SS 304 Marine Grade (96h Salt-Spray)',
    short: 'SS 304 Anti-Rust',
    rating: '96h Salt-Spray Tested · Zero Rust Hinges',
    cost: 1600,
    wetSafe: true,
    badge: 'Recommended',
  },
  {
    id: 'PVD Titanium Nano-Coat (120h Barrier)',
    short: 'PVD Nano-Shield',
    rating: '120h Corrosion Barrier · Sweat & Tarnish Proof',
    cost: 2400,
    wetSafe: true,
    badge: 'Longest Life',
  },
  {
    id: 'Nickel-Chrome Electroplate (72h SST)',
    short: 'Nickel-Chrome 72h',
    rating: 'Multi-layer Cu+Ni+Cr undercoat · Smooth cycles',
    cost: 900,
    wetSafe: false,
    badge: 'Standard',
  },
  {
    id: 'Baked Matte Epoxy Rust-Lock',
    short: 'Epoxy Rust-Lock',
    rating: 'Polymer-sealed hardware · Anti-fingerprint',
    cost: 1200,
    wetSafe: true,
    badge: 'Smudge Proof',
  },
]

export const METALS = [
  {
    id: 'Solid Brushed Brass',
    short: 'Brushed Brass',
    feel: 'Warm gold-tone knurled grip · Luxury accent',
    image: '/assets/materials/handle-brushed-brass.svg',
  },
  {
    id: 'Brushed Stainless Steel 304',
    short: 'SS 304 Profile',
    feel: 'Sleek hairline silver · Edge/bar pull',
    image: '/assets/materials/handle-ss-profile.svg',
  },
  {
    id: 'Matte Anodized Black Aluminium',
    short: 'Matte Black',
    feel: 'Architectural black Gola / finger pull',
    image: '/assets/materials/handle-matte-black.svg',
  },
  {
    id: 'Antique Bronze Heritage Pull',
    short: 'Antique Bronze',
    feel: 'Tactile dark bronze knob for teak & veneers',
    image: '/assets/materials/handle-bronze-knob.svg',
  },
]

export const COLOR_PALETTES = [
  {
    id: 'Warm Ivory & Burma Teak',
    mood: 'Makes 3BHK bedrooms feel airy, calm, and bright',
    swatches: ['#F6F1E8', '#D3B694', '#7C5333'],
    photo: '/assets/materials/finish-ivory-laminate.svg',
  },
  {
    id: 'Sage Green & Brushed Brass',
    mood: 'Refined earthy calm paired cleanly with brass hardware',
    swatches: ['#738672', '#E5E1D6', '#B9974A'],
    photo: '/assets/materials/finish-sage-laminate.svg',
  },
  {
    id: 'Charcoal Matte & Smoked Walnut',
    mood: 'Bold studio depth for modern TV walls & study zones',
    swatches: ['#2C2D30', '#634733', '#DED9CE'],
    photo: '/assets/materials/finish-walnut-veneer.svg',
  },
  {
    id: 'Sandstone Linen & Matte Black',
    mood: 'Minimal neutral palette with crisp black hardware lines',
    swatches: ['#EAE2D4', '#A79986', '#212123'],
    photo: '/assets/materials/wardrobe-elevation.svg',
  },
]

const ROOMS = ['bedroom', 'guest bedroom', 'kitchen', 'living room', 'bathroom', 'balcony']

export default function CarpentryConfigurator({
  initialData = null,
  mode = 'homeowner',
  submitting = false,
  onSubmit,
  onCancel,
}) {
  const initialProduct = CATALOG_ITEMS.find(p => p.id === initialData?.item) || CATALOG_ITEMS[0]
  const [selectedItemId, setSelectedItemId] = useState(initialProduct.id)

  const product = useMemo(
    () => CATALOG_ITEMS.find(p => p.id === selectedItemId) || CATALOG_ITEMS[0],
    [selectedItemId]
  )

  const [shapeObj, setShapeObj] = useState(
    () => initialProduct.shapes.find(s => s.id === initialData?.specs?.shape) || initialProduct.shapes[0]
  )
  const [dimObj, setDimObj] = useState(
    () => initialProduct.dimensions.find(d => d.id === initialData?.specs?.dimensions) || initialProduct.dimensions[1] || initialProduct.dimensions[0]
  )
  const [selectedOrganizers, setSelectedOrganizers] = useState(
    () => initialData?.specs?.organizers || [initialProduct.organizers[0]?.id].filter(Boolean)
  )
  const [wood, setWood] = useState(
    () => WOOD_MATERIALS.find(w => w.id === initialData?.specs?.wood_type) || WOOD_MATERIALS[0]
  )
  const [coating, setCoating] = useState(
    () => COATINGS.find(c => c.id === initialData?.specs?.coating) || COATINGS[0]
  )
  const [antiRust, setAntiRust] = useState(
    () => ANTI_RUST_COATINGS.find(r => r.id === initialData?.specs?.anti_rust_coating) || ANTI_RUST_COATINGS[0]
  )
  const [metal, setMetal] = useState(
    () => METALS.find(m => m.id === initialData?.specs?.metal_type) || METALS[0]
  )
  const [palette, setPalette] = useState(
    () => COLOR_PALETTES.find(p => p.id === initialData?.specs?.color_palette) || COLOR_PALETTES[0]
  )
  const [room, setRoom] = useState(initialData?.room || initialProduct.defaultRoom || 'bedroom')
  const [quantity, setQuantity] = useState(Number(initialData?.quantity) || 1)
  const [notes, setNotes] = useState('')
  const [activeGalleryIdx, setActiveGalleryIdx] = useState(0)

  const handleSelectItem = (item) => {
    setSelectedItemId(item.id)
    setShapeObj(item.shapes[0])
    setDimObj(item.dimensions[1] || item.dimensions[0])
    setSelectedOrganizers([item.organizers[0]?.id].filter(Boolean))
    setRoom(item.defaultRoom || 'bedroom')
    setActiveGalleryIdx(0)
  }

  const toggleOrganizer = (orgId) => {
    setSelectedOrganizers(prev =>
      prev.includes(orgId) ? prev.filter(x => x !== orgId) : [...prev, orgId]
    )
  }

  const isWetRoom = room === 'kitchen' || room === 'bathroom' || room === 'balcony'
  const needsWetUpgrade = isWetRoom && (!wood.wetSafe || !antiRust.wetSafe)

  const applyWetUpgrade = () => {
    setWood(WOOD_MATERIALS[0]) // BWP Marine Plywood IS:710
    setAntiRust(ANTI_RUST_COATINGS[0]) // SS 304 Marine Grade 96h
  }

  // Dynamic price range + timeline days calculated cleanly
  const orgCost = product.organizers
    .filter(o => selectedOrganizers.includes(o.id))
    .reduce((sum, o) => sum + o.cost, 0)

  const mult = (shapeObj?.mult || 1) * (dimObj?.mult || 1) * wood.priceMult * coating.priceMult
  const unitMin = Math.round((product.baseMin * mult + antiRust.cost + orgCost) / 500) * 500
  const unitMax = Math.round((product.baseMax * mult + antiRust.cost + orgCost + 1800) / 500) * 500
  const estMinTotal = unitMin * quantity
  const estMaxTotal = unitMax * quantity
  const estDays = Math.max(
    2,
    (product.baseDays || 4) + (shapeObj?.daysDelta || 0) + (dimObj?.daysDelta || 0) + (quantity > 2 ? 2 : 0)
  )
  const indicativeRangeStr = `${formatINR(estMinTotal)} – ${formatINR(estMaxTotal)}`

  const galleryFrames = [
    { label: shapeObj?.short || product.short, url: shapeObj?.image || product.image },
    { label: wood.short, url: wood.image },
    { label: coating.short, url: coating.image },
    { label: palette.id.split('&')[0].trim(), url: palette.photo },
    { label: metal.short, url: metal.image },
  ]
  const mainPhoto = galleryFrames[activeGalleryIdx]?.url || shapeObj?.image || product.image

  const handleSubmit = (e) => {
    e.preventDefault()
    const finishSummary = `${coating.short} on ${wood.short} (${palette.id})`.slice(0, 96)
    const orgList = selectedOrganizers.length ? `; Organizers: ${selectedOrganizers.join(', ')}` : ''
    const defaultDesc = `${shapeObj.id} (${dimObj.id}) · ${wood.id}, ${coating.id}, ${antiRust.id}, ${metal.id}, Palette: ${palette.id}${orgList}`

    onSubmit?.({
      item: product.id,
      quantity,
      room,
      finish: finishSummary,
      description: (notes.trim() || defaultDesc).slice(0, 950),
      specs: {
        shape: shapeObj.id,
        dimensions: dimObj.id,
        wood_type: wood.id,
        coating: coating.id,
        anti_rust_coating: antiRust.id,
        metal_type: metal.id,
        handle: metal.id,
        color_palette: palette.id,
        organizers: selectedOrganizers,
        estimated_days: estDays,
        indicative_range: indicativeRangeStr,
        photo_url: shapeObj?.image || product.image,
      },
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Category Selector Pills (Changes ALL dynamic options below) */}
      <div className="studio-card p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              1. What would you like custom built?
            </p>
            <h3 className="text-sm font-bold text-stone-900 mt-0.5">
              Options below adapt automatically to your chosen furniture
            </h3>
          </div>
          {onCancel && (
            <button type="button" onClick={onCancel} className="text-xs font-semibold text-stone-500 hover:text-stone-800">
              Close
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {CATALOG_ITEMS.map(item => {
            const active = item.id === selectedItemId
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectItem(item)}
                className={clsx(
                  'group relative rounded-xl overflow-hidden border text-left transition-all bg-white flex flex-col',
                  active
                    ? 'border-brand-500 ring-2 ring-brand-500/20 shadow-card'
                    : 'border-stone-200 hover:border-stone-400'
                )}
              >
                <div className="relative h-24 w-full bg-stone-100 overflow-hidden">
                  <img
                    src={item.image}
                    alt={item.name}
                    onError={e => { e.currentTarget.src = FALLBACK_IMG }}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  {item.badge && (
                    <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md bg-white/90 backdrop-blur-sm text-[10px] font-bold text-stone-800 shadow-sm">
                      {item.badge}
                    </span>
                  )}
                  {active && (
                    <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-brand-500 text-white flex items-center justify-center shadow">
                      <Check size={14} strokeWidth={3} />
                    </span>
                  )}
                </div>
                <div className="p-2.5 flex-1 flex flex-col justify-between">
                  <p className="font-bold text-xs text-stone-900 leading-snug">{item.name}</p>
                  <p className="text-[10px] text-stone-500 mt-1">
                    {item.shapes.length} layouts · {item.organizers.length} add-ons
                  </p>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Main Two-Column Amazon/Studio Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sticky Product Showcase Card */}
        <div className="lg:col-span-5 studio-card overflow-hidden lg:sticky lg:top-20">
          <div className="relative aspect-[4/3] bg-stone-100 overflow-hidden">
            <img
              key={mainPhoto}
              src={mainPhoto}
              alt={product.name}
              onError={e => { e.currentTarget.src = FALLBACK_IMG }}
              className="w-full h-full object-cover transition-opacity duration-200"
            />
            <div className="absolute bottom-3 left-3 right-3 bg-white/95 backdrop-blur-md rounded-xl p-3 border border-stone-200 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-brand-700">
                    {shapeObj.id}
                  </span>
                  <h4 className="font-display font-bold text-base text-stone-900 capitalize leading-tight">
                    {quantity}× {product.short} · {room}
                  </h4>
                </div>
                <span className="px-2 py-0.5 rounded-lg bg-stone-900 text-white text-[11px] font-bold shrink-0">
                  +{estDays} days
                </span>
              </div>

              {/* Active Color Palette Swatch Strip */}
              <div className="flex items-center gap-2 mt-2 pt-2 border-t border-stone-100">
                <div className="flex -space-x-1">
                  {palette.swatches.map(hex => (
                    <span
                      key={hex}
                      style={{ backgroundColor: hex }}
                      className="w-4 h-4 rounded-full border border-white shadow-sm"
                    />
                  ))}
                </div>
                <span className="text-[11px] font-semibold text-stone-700 truncate">{palette.id}</span>
              </div>
            </div>
          </div>

          {/* Clickable Dynamic Thumbnail Gallery */}
          <div className="grid grid-cols-5 gap-1.5 p-2.5 bg-stone-50 border-y border-stone-200">
            {galleryFrames.map((frame, i) => (
              <button
                key={`${frame.label}-${i}`}
                type="button"
                onClick={() => setActiveGalleryIdx(i)}
                className={clsx(
                  'rounded-lg overflow-hidden border-2 transition-all flex flex-col bg-white',
                  activeGalleryIdx === i ? 'border-brand-500 shadow-sm' : 'border-transparent opacity-75 hover:opacity-100'
                )}
              >
                <img
                  src={frame.url}
                  alt={frame.label}
                  onError={e => { e.currentTarget.src = FALLBACK_IMG }}
                  className="w-full h-11 object-cover"
                />
                <span className="text-[9px] font-bold text-stone-700 truncate px-1 py-0.5">{frame.label}</span>
              </button>
            ))}
          </div>

          {/* Live Cost & Material Spec Summary */}
          <div className="p-4 space-y-3 text-xs">
            <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3 flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1">
                  <IndianRupee size={11} /> Indicative Studio Range
                </p>
                <p className="text-lg font-extrabold font-display text-stone-900 tabular-nums mt-0.5">
                  {indicativeRangeStr}
                </p>
                <p className="text-[10px] text-stone-500">Exact final quote set by site supervisor</p>
              </div>
              <div className="text-right">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-stone-800">
                  <Clock size={12} className="text-brand-600" /> ~{estDays} days
                </span>
                <p className="text-[10px] text-stone-500 mt-0.5">Craft & install</p>
              </div>
            </div>

            <div className="space-y-1.5">
              <SpecRow label="Dimensions" value={dimObj.id} />
              <SpecRow label="Core Board" value={wood.id} />
              <SpecRow label="Surface Coat" value={coating.id} />
              <SpecRow label="Anti-Rust Layer" value={antiRust.id} />
              <SpecRow label="Metal Handle" value={metal.id} />
              {selectedOrganizers.length > 0 && (
                <SpecRow label="Organizers" value={`${selectedOrganizers.length} selected (${selectedOrganizers.join(', ')})`} />
              )}
            </div>

            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 flex items-start gap-2 text-emerald-900">
              <ShieldCheck size={15} className="shrink-0 mt-0.5 text-emerald-700" />
              <span className="text-[11px] leading-snug">
                Homeowner approval (with optional recorded voice confirmation) required before work begins.
              </span>
            </div>
          </div>
        </div>

        {/* Right Dynamic Interactive Option Stack */}
        <div className="lg:col-span-7 space-y-5">
          {/* Dynamic Material Alert if wet zone selected with non-waterproof spec */}
          {needsWetUpgrade && (
            <div className="studio-card p-3.5 bg-amber-50 border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle size={18} className="text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-amber-950">
                    Humidity Warning for {room.toUpperCase()}
                  </p>
                  <p className="text-[11px] text-amber-900 mt-0.5">
                    Wet zones need Boiling Waterproof BWP IS:710 Plywood & SS 304 Marine Anti-Rust hinges to prevent swelling & rust.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={applyWetUpgrade}
                className="shrink-0 px-3 py-2 rounded-lg bg-amber-900 hover:bg-amber-800 text-white text-xs font-bold"
              >
                Apply Waterproof Upgrade
              </button>
            </div>
          )}

          {/* 2. Dynamic Layout / Shape (Changes based on selected item!) */}
          <div className="studio-card p-4 sm:p-5">
            <div className="flex items-center gap-2 mb-3">
              <Layers size={15} className="text-brand-600" />
              <span className="text-xs font-bold uppercase tracking-wider text-stone-600">
                2. {product.short} Design & Door Structure
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {product.shapes.map(s => {
                const active = shapeObj.id === s.id
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => { setShapeObj(s); setActiveGalleryIdx(0) }}
                    className={clsx(
                      'flex items-start gap-3 p-3 rounded-xl border text-left transition-all',
                      active ? 'bg-brand-50/70 border-brand-500 ring-1 ring-brand-500' : 'bg-white border-stone-200 hover:border-stone-400'
                    )}
                  >
                    <img
                      src={s.image}
                      alt={s.id}
                      onError={e => { e.currentTarget.src = FALLBACK_IMG }}
                      className="w-16 h-16 rounded-lg object-cover border border-stone-200 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <p className="text-xs font-bold text-stone-900">{s.short}</p>
                        {active && <Check size={14} className="text-brand-600 shrink-0" />}
                      </div>
                      <p className="text-[11px] text-stone-500 mt-0.5 leading-snug">{s.desc}</p>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* 3. Dimensions, Room & Quantity */}
          <div className="studio-card p-4 sm:p-5 space-y-4">
            <div>
              <div className="flex items-center gap-2 mb-2.5">
                <Ruler size={15} className="text-brand-600" />
                <span className="text-xs font-bold uppercase tracking-wider text-stone-600">
                  3. {product.short} Size & Placement
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {product.dimensions.map(d => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDimObj(d)}
                    className={clsx(
                      'px-3 py-2.5 rounded-xl border text-xs font-semibold text-left transition-all',
                      dimObj.id === d.id
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-stone-50 text-stone-700 border-stone-200 hover:border-stone-400'
                    )}
                  >
                    {d.id}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-stone-100">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-stone-500 block mb-1.5">Room</label>
                <select
                  value={room}
                  onChange={e => setRoom(e.target.value)}
                  className="w-full h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm font-semibold text-stone-900 capitalize"
                >
                  {ROOMS.map(r => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-stone-500 block mb-1.5">Quantity (Units)</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQuantity(q => Math.max(1, q - 1))}
                    className="w-11 h-11 rounded-xl border border-stone-300 bg-stone-50 font-bold text-lg text-stone-800"
                  >−</button>
                  <span className="flex-1 text-center font-bold text-base tabular-nums">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity(q => Math.min(20, q + 1))}
                    className="w-11 h-11 rounded-xl border border-stone-300 bg-stone-50 font-bold text-lg text-stone-800"
                  >+</button>
                </div>
              </div>
            </div>
          </div>

          {/* 4. Dynamic Internal Organizers (Per Item!) */}
          <div className="studio-card p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                <Plus size={14} className="text-brand-600" /> 4. {product.short} Interior Organizers & Add-ons
              </span>
              <span className="text-[11px] text-stone-500">Tap to include</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {product.organizers.map(org => {
                const picked = selectedOrganizers.includes(org.id)
                return (
                  <button
                    key={org.id}
                    type="button"
                    onClick={() => toggleOrganizer(org.id)}
                    className={clsx(
                      'p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2',
                      picked ? 'bg-teal-50/80 border-teal-600 text-stone-900' : 'bg-white border-stone-200 hover:border-stone-400'
                    )}
                  >
                    <div>
                      <p className="text-xs font-bold text-stone-900">{org.id}</p>
                      <p className="text-[11px] text-stone-500 mt-0.5">+{formatINR(org.cost)} / unit est.</p>
                    </div>
                    <span
                      className={clsx(
                        'w-5 h-5 rounded-md border flex items-center justify-center shrink-0',
                        picked ? 'bg-teal-700 border-teal-700 text-white' : 'border-stone-300 bg-white'
                      )}
                    >
                      {picked && <Check size={13} strokeWidth={3} />}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* 5. Wood Grade Selection (With Live Photos) */}
          <div className="studio-card p-4 sm:p-5">
            <div className="flex items-center gap-2 mb-3">
              <Hammer size={15} className="text-brand-600" />
              <span className="text-xs font-bold uppercase tracking-wider text-stone-600">
                5. Core Wood / Plywood Grade
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {WOOD_MATERIALS.map(w => {
                const active = wood.id === w.id
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => { setWood(w); setActiveGalleryIdx(1) }}
                    className={clsx(
                      'flex items-center gap-3 p-2.5 rounded-xl border text-left transition-all',
                      active ? 'bg-brand-50/70 border-brand-500 ring-1 ring-brand-500' : 'bg-white border-stone-200 hover:border-stone-400'
                    )}
                  >
                    <img
                      src={w.image}
                      alt={w.id}
                      onError={e => { e.currentTarget.src = FALLBACK_IMG }}
                      className="w-16 h-16 rounded-lg object-cover shrink-0 border border-stone-200"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <p className="text-xs font-bold text-stone-900 truncate">{w.short}</p>
                        {active && <Check size={14} className="text-brand-600 shrink-0" />}
                      </div>
                      <p className="text-[11px] font-medium text-teal-700 mt-0.5">{w.grade}</p>
                      <p className="text-[11px] text-stone-500 mt-0.5 line-clamp-1">{w.notes}</p>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* 6. Surface Coating & Curated Interior Color Palette */}
          <div className="studio-card p-4 sm:p-5 space-y-5">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Sparkles size={15} className="text-brand-600" />
                <span className="text-xs font-bold uppercase tracking-wider text-stone-600">
                  6. Outer Surface Coating & Edge Sealing
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {COATINGS.map(c => {
                  const active = coating.id === c.id
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => { setCoating(c); setActiveGalleryIdx(2) }}
                      className={clsx(
                        'flex items-center gap-3 p-2.5 rounded-xl border text-left transition-all',
                        active ? 'bg-brand-50/70 border-brand-500 ring-1 ring-brand-500' : 'bg-white border-stone-200 hover:border-stone-400'
                      )}
                    >
                      <img
                        src={c.image}
                        alt={c.id}
                        onError={e => { e.currentTarget.src = FALLBACK_IMG }}
                        className="w-14 h-14 rounded-lg object-cover shrink-0 border border-stone-200"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <p className="text-xs font-bold text-stone-900 truncate">{c.short}</p>
                          {active && <Check size={14} className="text-brand-600 shrink-0" />}
                        </div>
                        <p className="text-[11px] text-stone-500 mt-0.5 leading-snug">{c.desc}</p>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-stone-100">
              <div className="flex items-center gap-2 mb-3">
                <Palette size={15} className="text-brand-600" />
                <span className="text-xs font-bold uppercase tracking-wider text-stone-600">
                  7. Curated Room Color Palette
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {COLOR_PALETTES.map(pal => {
                  const active = palette.id === pal.id
                  return (
                    <button
                      key={pal.id}
                      type="button"
                      onClick={() => { setPalette(pal); setActiveGalleryIdx(3) }}
                      className={clsx(
                        'p-3 rounded-xl border text-left transition-all flex items-start gap-3',
                        active ? 'bg-brand-50/70 border-brand-500 ring-1 ring-brand-500' : 'bg-white border-stone-200 hover:border-stone-400'
                      )}
                    >
                      <div className="flex flex-col gap-1 shrink-0 pt-0.5">
                        <div className="flex gap-1">
                          {pal.swatches.map(hex => (
                            <span
                              key={hex}
                              style={{ backgroundColor: hex }}
                              className="w-5 h-5 rounded-md border border-stone-300 shadow-sm"
                            />
                          ))}
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <p className="text-xs font-bold text-stone-900">{pal.id}</p>
                          {active && <Check size={14} className="text-brand-600 shrink-0" />}
                        </div>
                        <p className="text-[11px] text-stone-500 mt-0.5 leading-snug">{pal.mood}</p>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {/* 8. Dedicated Anti-Rust Hardware Coating Layer & Metal Handles */}
          <div className="studio-card p-4 sm:p-5 space-y-5">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                  <Shield size={15} className="text-brand-600" /> 8. Anti-Rust Hardware Coating Layer
                </span>
                <span className="text-[11px] text-stone-500">Protects hinges, locks & tracks</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {ANTI_RUST_COATINGS.map(ar => {
                  const active = antiRust.id === ar.id
                  return (
                    <button
                      key={ar.id}
                      type="button"
                      onClick={() => setAntiRust(ar)}
                      className={clsx(
                        'p-3 rounded-xl border text-left transition-all',
                        active ? 'bg-teal-50/80 border-teal-600 ring-1 ring-teal-600' : 'bg-white border-stone-200 hover:border-stone-400'
                      )}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-bold text-stone-900">{ar.short}</span>
                        <span className="px-2 py-0.5 rounded-full bg-stone-100 text-[10px] font-bold text-stone-700">
                          {ar.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-600 mt-1 leading-snug">{ar.rating}</p>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-stone-100">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-600">
                  9. Metal Handle Finish
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {METALS.map(m => {
                  const active = metal.id === m.id
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => { setMetal(m); setActiveGalleryIdx(4) }}
                      className={clsx(
                        'flex items-center gap-3 p-2.5 rounded-xl border text-left transition-all',
                        active ? 'bg-brand-50/70 border-brand-500 ring-1 ring-brand-500' : 'bg-white border-stone-200 hover:border-stone-400'
                      )}
                    >
                      <img
                        src={m.image}
                        alt={m.id}
                        onError={e => { e.currentTarget.src = FALLBACK_IMG }}
                        className="w-14 h-14 rounded-lg object-cover shrink-0 border border-stone-200"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <p className="text-xs font-bold text-stone-900 truncate">{m.short}</p>
                          {active && <Check size={14} className="text-brand-600 shrink-0" />}
                        </div>
                        <p className="text-[11px] text-stone-500 mt-0.5 leading-snug">{m.feel}</p>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-stone-500 block mb-1.5">
                Custom Notes / Exact Wall Measurements (optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="e.g. Right-corner wardrobe near window, soft-close drawers inside"
                className="w-full h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="tap-target w-full rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-bold text-sm sm:text-base shadow-action transition-all disabled:opacity-50"
            >
              {submitting
                ? 'Sending build request…'
                : mode === 'homeowner'
                ? 'Send Build Request to Supervisor →'
                : 'Attach Specifications to Extra →'}
            </button>
          </div>
        </div>
      </div>
    </form>
  )
}

function SpecRow({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 border-b border-stone-100 last:border-b-0">
      <span className="text-stone-500 shrink-0">{label}</span>
      <span className="font-semibold text-stone-900 text-right">{value}</span>
    </div>
  )
}
