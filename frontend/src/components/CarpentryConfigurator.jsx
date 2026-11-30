import { useState, useMemo } from 'react'
import clsx from 'clsx'
import {
  Check, Sparkles, Layers, Hammer, ShieldCheck, Palette, Clock,
  IndianRupee, AlertCircle, Ruler, Shield, Plus
} from 'lucide-react'
import { formatINR } from '../utils/api'

const FALLBACK_IMG = '/assets/materials/wardrobe-elevation.jpg'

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
    image: '/assets/materials/wardrobe-elevation.jpg',
    shapes: [
      {
        id: 'Floor-to-Ceiling Sliding Wardrobe',
        short: 'Sliding + Loft',
        desc: 'Space-saving quiet glide track + overhead storage loft',
        mult: 1.18,
        daysDelta: 2,
        image: '/assets/materials/wardrobe-elevation.jpg',
      },
      {
        id: 'Mirrored Hinged Almirah',
        short: 'Mirrored Door',
        desc: 'Full-length beveled dressing mirror integrated on front shutter',
        mult: 1.12,
        daysDelta: 1,
        image: '/assets/materials/cupboard-modern.jpg',
      },
      {
        id: 'Classic Hinged Double Door',
        short: '2-Door Hinged',
        desc: 'Heavy soft-close hinges with inner lockable locker drawer',
        mult: 1.0,
        daysDelta: 0,
        image: '/assets/materials/wardrobe-elevation.jpg',
      },
      {
        id: 'Walk-in Open Closet Shelving',
        short: 'Walk-In Open',
        desc: 'Open modular compartments, hanger bays & illuminated display shelves',
        mult: 1.24,
        daysDelta: 2,
        image: '/assets/materials/solidwood-louver.jpg',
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
    image: '/assets/materials/cupboard-modern.jpg',
    shapes: [
      {
        id: 'Base + Overhead Modular Unit',
        short: 'Base & Wall',
        desc: 'Water-sealed kitchen storage with overhead glass-ready shutters',
        mult: 1.1,
        daysDelta: 1,
        image: '/assets/materials/cupboard-modern.jpg',
      },
      {
        id: 'Sage Tall Pantry Cabinet',
        short: 'Tall Pantry',
        desc: 'Deep pull-out dry grocery shelves from floor to ceiling',
        mult: 1.25,
        daysDelta: 2,
        image: '/assets/materials/cupboard-modern.jpg',
      },
      {
        id: 'Fluted Glass Display Cupboard',
        short: 'Fluted Shutter',
        desc: 'Architectural vertical slat shutters for dining crockery',
        mult: 1.15,
        daysDelta: 1,
        image: '/assets/materials/solidwood-louver.jpg',
      },
      {
        id: 'Solid Timber Sideboard',
        short: 'Timber Unit',
        desc: 'Warm crafted wood chest for corridor or dining corner',
        mult: 1.0,
        daysDelta: 0,
        image: '/assets/materials/solidwood-teak.jpg',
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
    image: '/assets/materials/drawers-chest.jpg',
    shapes: [
      {
        id: 'Under-Bed / Wardrobe Tandem Drawers',
        short: 'Tandem Soft-Close',
        desc: 'Silent full-extension 45kg load-rated sliding channels',
        mult: 1.0,
        daysDelta: 0,
        image: '/assets/materials/drawers-chest.jpg',
      },
      {
        id: 'Handleless Gola Chest Stack',
        short: 'Gola Groove',
        desc: '45-degree J-groove pull front with zero protruding handles',
        mult: 1.15,
        daysDelta: 1,
        image: '/assets/materials/channel-tandem.jpg',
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
    image: '/assets/materials/tv-console.jpg',
    shapes: [
      {
        id: 'Floating Low-Profile Media Console',
        short: 'Floating Console',
        desc: 'Wall-hung console for clean sweeping + backlit wall louver look',
        mult: 1.0,
        daysDelta: 0,
        image: '/assets/materials/tv-console.jpg',
      },
      {
        id: 'Fluted Panel + Display Console',
        short: 'Fluted Feature Wall',
        desc: 'Floor-to-ceiling vertical timber battens with hidden wire bay',
        mult: 1.28,
        daysDelta: 2,
        image: '/assets/materials/solidwood-louver.jpg',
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
    image: '/assets/materials/study-desk.jpg',
    shapes: [
      {
        id: 'Desk + Overhead Open Bookshelf',
        short: 'Desk + Loft Shelf',
        desc: 'Ergonomic depth tabletop with hidden power strip tray',
        mult: 1.0,
        daysDelta: 0,
        image: '/assets/materials/study-desk.jpg',
      },
      {
        id: 'L-Corner Executive Workstation',
        short: 'L-Corner Study',
        desc: 'Wrap-around desk + 3-drawer file pedestal on lockable castors',
        mult: 1.24,
        daysDelta: 1,
        image: '/assets/materials/finish-walnut-veneer.jpg',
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
    image: '/assets/materials/plywood-bwp.jpg',
    notes: 'Required for kitchens, sinks & humid rooms',
  },
  {
    id: 'BWR Commercial Plywood (IS:303)',
    short: 'BWR IS:303 Ply',
    grade: 'Moisture Resistant · Dry-Room Standard',
    priceMult: 1.0,
    wetSafe: false,
    image: '/assets/materials/plywood-bwr.jpg',
    notes: 'Ideal core for dry bedroom wardrobes',
  },
  {
    id: 'Solid Burma Teak & Vineer Ply',
    short: 'Burma Teak',
    grade: 'Natural Hardwood · Deep Golden Grain',
    priceMult: 1.38,
    wetSafe: true,
    image: '/assets/materials/solidwood-teak.jpg',
    notes: 'Heirloom teak frames, louvers & borders',
  },
  {
    id: 'High-Density HDHMR Board',
    short: 'HDHMR Board',
    grade: '850+ kg/m³ Density · CNC Routing Ready',
    priceMult: 0.96,
    wetSafe: false,
    image: '/assets/materials/plywood-hdhmr.jpg',
    notes: 'Smooth non-chip shutters & fluted profiles',
  },
]

export const COATINGS = [
  {
    id: '1mm Anti-Scratch Matte Laminate + PUR Band',
    short: 'PUR Matte Laminate',
    desc: 'Zero-gap laser edge banding · wipe-clean',
    priceMult: 1.0,
    image: '/assets/materials/finish-ivory-laminate.jpg',
  },
  {
    id: '2mm Mirror-Gloss European Acrylic',
    short: 'Mirror Acrylic',
    desc: 'Glass-like optical depth · UV fade-proof',
    priceMult: 1.18,
    image: '/assets/materials/finish-sage-laminate.jpg',
  },
  {
    id: 'White Oak Natural Veneer + Clear PU',
    short: 'Oak Veneer + PU',
    desc: 'Genuine sliced wood skin + matte PU shield',
    priceMult: 1.24,
    image: '/assets/materials/finish-walnut-veneer.jpg',
  },
  {
    id: 'Fluted Architectural Slats + Satin Coat',
    short: 'Fluted PU Coat',
    desc: '3D vertical grooved designer finish',
    priceMult: 1.2,
    image: '/assets/materials/finish-pu-coat.jpg',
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
    image: '/assets/materials/handle-brushed-brass.jpg',
  },
  {
    id: 'Brushed Stainless Steel 304',
    short: 'SS 304 Profile',
    feel: 'Sleek hairline silver · Edge/bar pull',
    image: '/assets/materials/handle-ss-profile.jpg',
  },
  {
    id: 'Matte Anodized Black Aluminium',
    short: 'Matte Black',
    feel: 'Architectural black Gola / finger pull',
    image: '/assets/materials/handle-matte-black.jpg',
  },
  {
    id: 'Antique Bronze Heritage Pull',
    short: 'Antique Bronze',
    feel: 'Tactile dark bronze knob for teak & veneers',
    image: '/assets/materials/handle-bronze-knob.jpg',
  },
]

export const COLOR_PALETTES = [
  {
    id: 'Warm Ivory & Burma Teak',
    mood: 'Makes 3BHK bedrooms feel airy, calm, and bright',
    swatches: ['#F6F1E8', '#D3B694', '#7C5333'],
    photo: '/assets/materials/finish-ivory-laminate.jpg',
  },
  {
    id: 'Sage Green & Brushed Brass',
    mood: 'Refined earthy calm paired cleanly with brass hardware',
    swatches: ['#738672', '#E5E1D6', '#B9974A'],
    photo: '/assets/materials/finish-sage-laminate.jpg',
  },
  {
    id: 'Charcoal Matte & Smoked Walnut',
    mood: 'Bold studio depth for modern TV walls & study zones',
    swatches: ['#2C2D30', '#634733', '#DED9CE'],
    photo: '/assets/materials/finish-walnut-veneer.jpg',
  },
  {
    id: 'Sandstone Linen & Matte Black',
    mood: 'Minimal neutral palette with crisp black hardware lines',
    swatches: ['#EAE2D4', '#A79986', '#212123'],
    photo: '/assets/materials/wardrobe-elevation.jpg',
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
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#816D60]">
              1. What would you like custom built?
            </p>
            <h3 className="text-sm font-bold text-[#49372B] mt-0.5">
              Options below adapt automatically to your chosen furniture
            </h3>
          </div>
          {onCancel && (
            <button type="button" onClick={onCancel} className="text-xs font-semibold text-[#816D60] hover:text-[#49372B]">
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
                  'group relative rounded-xl overflow-hidden border text-left transition-all bg-[#FFF8EA] flex flex-col',
                  active
                    ? 'border-[#6B1D2A] ring-2 ring-[#C07D18]/40 shadow-card'
                    : 'border-[#E8D8BD] hover:border-[#C07D18]'
                )}
              >
                <div className="relative h-24 w-full bg-[#F3E3C3] overflow-hidden">
                  <img
                    src={item.image}
                    alt={item.name}
                    onError={e => { e.currentTarget.src = FALLBACK_IMG }}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  {item.badge && (
                    <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md bg-[#FFF8EA]/95 backdrop-blur-sm border border-[#E8D8BD] text-[10px] font-bold text-[#49372B] shadow-sm">
                      {item.badge}
                    </span>
                  )}
                  {active && (
                    <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[#6B1D2A] text-white flex items-center justify-center shadow">
                      <Check size={14} strokeWidth={3} />
                    </span>
                  )}
                </div>
                <div className="p-2.5 flex-1 flex flex-col justify-between">
                  <p className="font-bold text-xs text-[#49372B] leading-snug">{item.name}</p>
                  <p className="text-[10px] text-[#816D60] mt-1">
                    {item.shapes.length} layouts · {item.organizers.length} add-ons
                  </p>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Main Two-Column Studio Configurator Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sticky Product Showcase Card */}
        <div className="lg:col-span-5 studio-card overflow-hidden lg:sticky lg:top-20">
          <div className="relative aspect-[4/3] bg-[#F3E3C3] overflow-hidden">
            <img
              key={mainPhoto}
              src={mainPhoto}
              alt={product.name}
              onError={e => { e.currentTarget.src = FALLBACK_IMG }}
              className="w-full h-full object-cover transition-opacity duration-200"
            />
            <div className="absolute bottom-3 left-3 right-3 bg-[#FFF8EA]/95 backdrop-blur-md rounded-xl p-3 border border-[#E8D8BD] shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B1D2A]">
                    {shapeObj.id}
                  </span>
                  <h4 className="font-display font-bold text-base text-[#49372B] capitalize leading-tight">
                    {quantity}× {product.short} · {room}
                  </h4>
                </div>
                <span className="px-2 py-0.5 rounded-lg bg-[#6B1D2A] text-white text-[11px] font-bold shrink-0">
                  +{estDays} days
                </span>
              </div>

              {/* Active Color Palette Swatch Strip */}
              <div className="flex items-center gap-2 mt-2 pt-2 border-t border-[#E8D8BD]">
                <div className="flex -space-x-1">
                  {palette.swatches.map(hex => (
                    <span
                      key={hex}
                      style={{ backgroundColor: hex }}
                      className="w-4 h-4 rounded-full border border-[#FFF8EA] shadow-sm"
                    />
                  ))}
                </div>
                <span className="text-[11px] font-semibold text-[#49372B] truncate">{palette.id}</span>
              </div>
            </div>
          </div>

          {/* Clickable Dynamic Thumbnail Gallery */}
          <div className="grid grid-cols-5 gap-1.5 p-2.5 bg-[#FBF3E4] border-y border-[#E8D8BD]">
            {galleryFrames.map((frame, i) => (
              <button
                key={`${frame.label}-${i}`}
                type="button"
                onClick={() => setActiveGalleryIdx(i)}
                className={clsx(
                  'rounded-lg overflow-hidden border-2 transition-all flex flex-col bg-[#FFF8EA]',
                  activeGalleryIdx === i ? 'border-[#6B1D2A] shadow-sm' : 'border-transparent opacity-75 hover:opacity-100'
                )}
              >
                <img
                  src={frame.url}
                  alt={frame.label}
                  onError={e => { e.currentTarget.src = FALLBACK_IMG }}
                  className="w-full h-11 object-cover"
                />
                <span className="text-[9px] font-bold text-[#49372B] truncate px-1 py-0.5">{frame.label}</span>
              </button>
            ))}
          </div>

          {/* Live Cost & Material Spec Summary */}
          <div className="p-4 space-y-3 text-xs">
            <div className="bg-[#F3E3C3]/70 border border-[#E8D8BD] rounded-xl p-3 flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#9A6210] flex items-center gap-1">
                  <IndianRupee size={11} /> Indicative Studio Range
                </p>
                <p className="text-lg font-extrabold font-display text-[#49372B] tabular-nums mt-0.5">
                  {indicativeRangeStr}
                </p>
                <p className="text-[10px] text-[#816D60]">Exact final quote set by site supervisor</p>
              </div>
              <div className="text-right">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#49372B]">
                  <Clock size={12} className="text-[#6B1D2A]" /> ~{estDays} days
                </span>
                <p className="text-[10px] text-[#816D60] mt-0.5">Craft &amp; install</p>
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
                    Wet zones need Boiling Waterproof BWP IS:710 Plywood &amp; SS 304 Marine Anti-Rust hinges to prevent swelling &amp; rust.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={applyWetUpgrade}
                className="shrink-0 px-3 py-2 rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white text-xs font-bold"
              >
                Apply Waterproof Upgrade
              </button>
            </div>
          )}

          {/* 2. Dynamic Layout / Shape (Changes based on selected item!) */}
          <div className="studio-card p-4 sm:p-5">
            <div className="flex items-center gap-2 mb-3">
              <Layers size={15} className="text-[#6B1D2A]" />
              <span className="text-xs font-bold uppercase tracking-wider text-[#816D60]">
                2. {product.short} Design &amp; Door Structure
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
                      active ? 'bg-[#FDF3F4] border-[#6B1D2A] ring-1 ring-[#C07D18]' : 'bg-[#FFF8EA] border-[#E8D8BD] hover:border-[#C07D18]'
                    )}
                  >
                    <img
                      src={s.image}
                      alt={s.id}
                      onError={e => { e.currentTarget.src = FALLBACK_IMG }}
                      className="w-16 h-16 rounded-lg object-cover border border-[#E8D8BD] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <p className="text-xs font-bold text-[#49372B]">{s.short}</p>
                        {active && <Check size={14} className="text-[#6B1D2A] shrink-0" />}
                      </div>
                      <p className="text-[11px] text-[#816D60] mt-0.5 leading-snug">{s.desc}</p>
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
                <Ruler size={15} className="text-[#6B1D2A]" />
                <span className="text-xs font-bold uppercase tracking-wider text-[#816D60]">
                  3. {product.short} Size &amp; Placement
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
                        ? 'bg-[#6B1D2A] text-white border-[#6B1D2A] shadow-sm'
                        : 'bg-[#FBF3E4] text-[#49372B] border-[#E8D8BD] hover:border-[#C07D18]'
                    )}
                  >
                    {d.id}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E8D8BD]">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-[#816D60] block mb-1.5">Room</label>
                <select
                  value={room}
                  onChange={e => setRoom(e.target.value)}
                  className="w-full h-11 rounded-xl border border-[#E8D8BD] bg-[#FFF8EA] px-3 text-sm font-semibold text-[#49372B] capitalize focus:outline-none focus:border-[#6B1D2A]"
                >
                  {ROOMS.map(r => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-[#816D60] block mb-1.5">Quantity (Units)</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQuantity(q => Math.max(1, q - 1))}
                    className="w-11 h-11 rounded-xl border border-[#E8D8BD] bg-[#FBF3E4] hover:bg-[#F3E3C3] font-bold text-lg text-[#49372B] transition-colors"
                  >−</button>
                  <span className="flex-1 text-center font-bold text-base tabular-nums text-[#49372B]">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity(q => Math.min(20, q + 1))}
                    className="w-11 h-11 rounded-xl border border-[#E8D8BD] bg-[#FBF3E4] hover:bg-[#F3E3C3] font-bold text-lg text-[#49372B] transition-colors"
                  >+</button>
                </div>
              </div>
            </div>
          </div>

          {/* 4. Dynamic Internal Organizers (Per Item!) */}
          <div className="studio-card p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-[#816D60] flex items-center gap-1.5">
                <Plus size={14} className="text-[#6B1D2A]" /> 4. {product.short} Interior Organizers &amp; Add-ons
              </span>
              <span className="text-[11px] text-[#816D60]">Tap to include</span>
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
                      picked ? 'bg-[#FDF3F4] border-[#6B1D2A] text-[#49372B] ring-1 ring-[#C07D18]' : 'bg-[#FFF8EA] border-[#E8D8BD] hover:border-[#C07D18]'
                    )}
                  >
                    <div>
                      <p className="text-xs font-bold text-[#49372B]">{org.id}</p>
                      <p className="text-[11px] text-[#816D60] mt-0.5">+{formatINR(org.cost)} / unit est.</p>
                    </div>
                    <span
                      className={clsx(
                        'w-5 h-5 rounded-md border flex items-center justify-center shrink-0',
                        picked ? 'bg-[#6B1D2A] border-[#6B1D2A] text-white' : 'border-[#E8D8BD] bg-[#FBF3E4]'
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
              <Hammer size={15} className="text-[#6B1D2A]" />
              <span className="text-xs font-bold uppercase tracking-wider text-[#816D60]">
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
                      active ? 'bg-[#FDF3F4] border-[#6B1D2A] ring-1 ring-[#C07D18]' : 'bg-[#FFF8EA] border-[#E8D8BD] hover:border-[#C07D18]'
                    )}
                  >
                    <img
                      src={w.image}
                      alt={w.id}
                      onError={e => { e.currentTarget.src = FALLBACK_IMG }}
                      className="w-16 h-16 rounded-lg object-cover shrink-0 border border-[#E8D8BD]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <p className="text-xs font-bold text-[#49372B] truncate">{w.short}</p>
                        {active && <Check size={14} className="text-[#6B1D2A] shrink-0" />}
                      </div>
                      <p className="text-[11px] font-medium text-[#9A6210] mt-0.5">{w.grade}</p>
                      <p className="text-[11px] text-[#816D60] mt-0.5 line-clamp-1">{w.notes}</p>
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
                <Sparkles size={15} className="text-[#6B1D2A]" />
                <span className="text-xs font-bold uppercase tracking-wider text-[#816D60]">
                  6. Outer Surface Coating &amp; Edge Sealing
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
                        active ? 'bg-[#FDF3F4] border-[#6B1D2A] ring-1 ring-[#C07D18]' : 'bg-[#FFF8EA] border-[#E8D8BD] hover:border-[#C07D18]'
                      )}
                    >
                      <img
                        src={c.image}
                        alt={c.id}
                        onError={e => { e.currentTarget.src = FALLBACK_IMG }}
                        className="w-14 h-14 rounded-lg object-cover shrink-0 border border-[#E8D8BD]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <p className="text-xs font-bold text-[#49372B] truncate">{c.short}</p>
                          {active && <Check size={14} className="text-[#6B1D2A] shrink-0" />}
                        </div>
                        <p className="text-[11px] text-[#816D60] mt-0.5 leading-snug">{c.desc}</p>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-[#E8D8BD]">
              <div className="flex items-center gap-2 mb-3">
                <Palette size={15} className="text-[#6B1D2A]" />
                <span className="text-xs font-bold uppercase tracking-wider text-[#816D60]">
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
                        active ? 'bg-[#FDF3F4] border-[#6B1D2A] ring-1 ring-[#C07D18]' : 'bg-[#FFF8EA] border-[#E8D8BD] hover:border-[#C07D18]'
                      )}
                    >
                      <div className="flex flex-col gap-1 shrink-0 pt-0.5">
                        <div className="flex gap-1">
                          {pal.swatches.map(hex => (
                            <span
                              key={hex}
                              style={{ backgroundColor: hex }}
                              className="w-5 h-5 rounded-md border border-[#E8D8BD] shadow-sm"
                            />
                          ))}
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <p className="text-xs font-bold text-[#49372B]">{pal.id}</p>
                          {active && <Check size={14} className="text-[#6B1D2A] shrink-0" />}
                        </div>
                        <p className="text-[11px] text-[#816D60] mt-0.5 leading-snug">{pal.mood}</p>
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
                <span className="text-xs font-bold uppercase tracking-wider text-[#816D60] flex items-center gap-1.5">
                  <Shield size={15} className="text-[#6B1D2A]" /> 8. Anti-Rust Hardware Coating Layer
                </span>
                <span className="text-[11px] text-[#816D60]">Protects hinges, locks &amp; tracks</span>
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
                        active ? 'bg-[#FDF3F4] border-[#6B1D2A] ring-1 ring-[#C07D18]' : 'bg-[#FFF8EA] border-[#E8D8BD] hover:border-[#C07D18]'
                      )}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-bold text-[#49372B]">{ar.short}</span>
                        <span className="px-2 py-0.5 rounded-full bg-[#F3E3C3] text-[10px] font-bold text-[#49372B]">
                          {ar.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#816D60] mt-1 leading-snug">{ar.rating}</p>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-[#E8D8BD]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-[#816D60]">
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
                        active ? 'bg-[#FDF3F4] border-[#6B1D2A] ring-1 ring-[#C07D18]' : 'bg-[#FFF8EA] border-[#E8D8BD] hover:border-[#C07D18]'
                      )}
                    >
                      <img
                        src={m.image}
                        alt={m.id}
                        onError={e => { e.currentTarget.src = FALLBACK_IMG }}
                        className="w-14 h-14 rounded-lg object-cover shrink-0 border border-[#E8D8BD]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <p className="text-xs font-bold text-[#49372B] truncate">{m.short}</p>
                          {active && <Check size={14} className="text-[#6B1D2A] shrink-0" />}
                        </div>
                        <p className="text-[11px] text-[#816D60] mt-0.5 leading-snug">{m.feel}</p>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-[#816D60] block mb-1.5">
                Custom Notes / Exact Wall Measurements (optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="e.g. Right-corner wardrobe near window, soft-close drawers inside"
                className="w-full h-11 rounded-xl border border-[#E8D8BD] bg-[#FFF8EA] px-3 text-sm text-[#49372B] placeholder-[#816D60] focus:outline-none focus:border-[#6B1D2A]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="tap-target w-full rounded-xl bg-[#6B1D2A] hover:bg-[#521520] text-white font-bold text-sm sm:text-base shadow-action transition-all disabled:opacity-50"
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
    <div className="flex items-start justify-between gap-3 py-1.5 border-b border-[#E8D8BD] last:border-b-0">
      <span className="text-[#816D60] shrink-0">{label}</span>
      <span className="font-semibold text-[#49372B] text-right">{value}</span>
    </div>
  )
}
