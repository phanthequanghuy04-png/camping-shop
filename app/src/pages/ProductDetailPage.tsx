import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import ProductCard from '../components/ProductCard'
import { dispatchAddToCart } from '../components/ProductCard'
import ProductDetails from '../components/ProductDetails'
import ReviewFilter from '../components/ReviewFilter'
import StickyBuyBar from '../components/StickyBuyBar'
import {
  formatPrice,
  getCategoryById,
  getProductById,
  getProductsByCategory,
  resolveImage,
} from '../data/products'
import type { Product } from '../data/types'
import { getProduct, getProducts } from '../lib/api'
import { flyToCart } from '../lib/flyToCart'
import { setScrollLocked } from '../lib/animations'
import { trapTabKey } from '../lib/focusTrap'
import { showToast } from '../lib/toast'
import { requireLogin } from '../lib/requireLogin'

/**
 * Trang chi tiết sản phẩm.
 * - Đọc :id từ URL, hiện ảnh lớn, tên, giá VND, mô tả, rating, tồn kho.
 * - Chọn số lượng, nút "Thêm vào giỏ" và "Mua ngay" (tới /cart).
 * - Thêm vào giỏ dùng custom event 'add-to-cart' (xem ProductCard.tsx):
 *   chưa có CartContext (src/context/ đang trống), CartContext sau này
 *   chỉ cần lắng nghe event này là giỏ hoạt động, không cần sửa file này.
 * - Sản phẩm liên quan: cùng danh mục, đang bán, tối đa 4 món.
 */
export default function ProductDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const imgRef = useRef<HTMLImageElement>(null)
  const [quantity, setQuantity] = useState(1)
  const [added, setAdded] = useState(false)
  // Số lượng của lần thêm gần nhất (thanh mua dính #221 có thể thêm với
  // số lượng khác với ô chọn trên trang) — hiện trong thông báo trạng thái.
  const [addedQty, setAddedQty] = useState(1)
  // Sản phẩm: thử API trước (lấy tồn kho mới nhất), lỗi thì dùng local.
  const [apiProduct, setApiProduct] = useState<Product | null | undefined>(
    undefined,
  )
  const [apiRelated, setApiRelated] = useState<Product[] | null>(null)
  // Xem ảnh lớn (lightbox): bấm vào ảnh lớn để xem toàn màn hình.
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const lightboxCloseRef = useRef<HTMLButtonElement>(null)
  // WCAG 2.4.3 (M4): nút ảnh đã mở lightbox + khung dialog — để bẫy
  // Tab và trả focus khi đóng.
  const lightboxOpenerRef = useRef<HTMLButtonElement>(null)
  const lightboxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!lightboxOpen) return
    setScrollLocked(true)
    lightboxCloseRef.current?.focus()
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false)
      // WCAG 2.4.3 (M4): bẫy Tab trong lightbox.
      trapTabKey(e, lightboxRef.current)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      setScrollLocked(false)
    }
  }, [lightboxOpen])

  // WCAG 2.4.3 (M4): đóng lightbox thì trả focus về nút ảnh đã mở nó.
  // (Chỉ trả khi vừa chuyển từ mở sang đóng — không giật focus lúc
  // mới vào trang, khi lightbox chưa từng mở.)
  const prevLightboxOpenRef = useRef(false)
  useEffect(() => {
    if (prevLightboxOpenRef.current && !lightboxOpen) {
      lightboxOpenerRef.current?.focus({ preventScroll: true })
    }
    prevLightboxOpenRef.current = lightboxOpen
  }, [lightboxOpen])

  useEffect(() => {
    if (!id) return
    let cancelled = false
    void (async () => {
      try {
        const product = await getProduct(Number(id))
        if (cancelled) return
        setApiProduct(product)
        if (product.id_category) {
          const sameCategory = await getProducts({
            category: product.id_category,
          })
          if (!cancelled) {
            setApiRelated(
              sameCategory.filter((p) => p.id !== product.id).slice(0, 4),
            )
          }
        }
      } catch {
        if (!cancelled) setApiProduct(null) // fallback local bên dưới
      }
    })()
    return () => {
      cancelled = true
    }
  }, [id])

  // apiProduct: undefined = đang chờ API; null = API lỗi -> dùng local.
  const product =
    apiProduct === undefined
      ? id
        ? getProductById(Number(id))
        : undefined
      : (apiProduct ?? (id ? getProductById(Number(id)) : undefined))

  if (!product) {
    return (
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-3xl bg-background px-4 py-16 text-center text-foreground">
        <h1 className="font-[Be_Vietnam_Pro,Inter,sans-serif] text-3xl font-bold text-foreground">
          Không tìm thấy sản phẩm
        </h1>
        <p className="mt-4 text-muted-foreground">
          Sản phẩm bạn vừa mở không tồn tại hoặc đã ngừng bán.
        </p>
        <Link
          to="/shop"
          className="mt-8 inline-block min-h-11 rounded-xl bg-[#2D6A4F] px-5 py-2.5 font-medium text-white transition hover:bg-[#1B4332] focus:outline-2 focus:outline-offset-2 focus:outline-ring"
        >
          Về cửa hàng
        </Link>
      </main>
    )
  }

  const category = product.id_category
    ? getCategoryById(product.id_category)
    : undefined
  // Hết hàng khi tồn kho = 0 hoặc admin đã chuyển trạng thái Hết hàng (2).
  const outOfStock = product.quantity <= 0 || product.status === 2
  const maxQuantity = Math.max(1, product.quantity)
  const related =
    apiRelated ??
    (product.id_category
      ? getProductsByCategory(product.id_category)
          .filter((p) => p.id !== product.id)
          .slice(0, 4)
      : [])

  // qty mặc định = số lượng đang chọn trên trang; thanh mua dính #221
  // truyền số lượng riêng từ sheet của nó.
  const handleAddToCart = (qty: number = quantity) => {
    if (outOfStock) return
    // Thêm vào giỏ cần đăng nhập: khách vãng lai được chuyển sang /login.
    if (!requireLogin(navigate, 'thêm vào giỏ hàng')) return
    dispatchAddToCart(product.id, qty)
    setAddedQty(qty)
    setAdded(true)
    window.setTimeout(() => setAdded(false), 1400)
    // #442 — ảnh bay vào giỏ, badge nảy lên; KHÔNG mở ngăn giỏ nữa
    // (Huy yêu cầu 2026-11-28: thêm vào giỏ thì đừng tự bật ngăn giỏ lên).
    flyToCart(resolveImage(product.image), imgRef.current)
    showToast('Đã thêm vào giỏ')
  }

  const handleBuyNow = (qty: number = quantity) => {
    if (outOfStock) return
    // Mua ngay cần đăng nhập: khách vãng lai được chuyển sang /login.
    if (!requireLogin(navigate, 'mua ngay')) return
    dispatchAddToCart(product.id, qty)
    navigate('/cart')
  }

  return (
    <main id="main-content" tabIndex={-1} className="bg-background text-foreground">
      <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 md:py-12">
        {/* WCAG 1.4.1 (M2): link breadcrumb gạch chân MẶC ĐỊNH (không chỉ
            hover) — trước đây chỉ phân biệt link bằng màu (1,12:1). */}
        <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
          <Link to="/" className="underline underline-offset-4 hover:text-primary-text">
            Trang chủ
          </Link>
          {' / '}
          <Link to="/shop" className="underline underline-offset-4 hover:text-primary-text">
            Cửa hàng
          </Link>
          {category && (
            <>
              {' / '}
              <Link
                to={`/shop?category=${category.id}`}
                className="underline underline-offset-4 hover:text-primary-text"
              >
                {category.name}
              </Link>
            </>
          )}
          {' / '}
          <span className="font-medium text-foreground">{product.name}</span>
        </nav>

        {/* Hai cột dùng data-aos="fade" (chỉ mờ dần): fade-right/fade-left trượt 100px ngang làm bấm nhầm nút Thêm/Mua ngay khi khối đang hiện ra — đã đo được 2026-11-28. */}
        <div className="mt-6 grid gap-8 md:grid-cols-2">
          <div data-aos="fade">
            {/* Khung kính quanh ảnh lớn (Huy yêu cầu 2026-11-28: thẻ ảnh
                thiếu tương phản với nền kem) — viền + bóng của khung,
                ảnh giữ object-contain bên trong. */}
            <div className="pdp-img">
              <button
                type="button"
                ref={lightboxOpenerRef}
                onClick={() => setLightboxOpen(true)}
                aria-label={`Xem ảnh lớn: ${product.name}`}
                className="relative block w-full cursor-zoom-in focus:outline-2 focus:outline-ring"
              >
                <img
                  ref={imgRef}
                  src={resolveImage(product.image)}
                  alt={product.name}
                  className="aspect-[4/3] w-full rounded-[16px] object-contain"
                />
                <span
                  aria-hidden="true"
                  className="absolute right-3 bottom-3 grid h-10 w-10 place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm"
                >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-5 w-5">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M21 21l-4.3-4.3M11 8v6M8 11h6" />
                </svg>
                </span>
              </button>
            </div>
          </div>

          <div data-aos="fade" data-aos-delay="100">
            {category && (
              <span className="inline-block rounded-lg bg-primary-soft px-2 py-0.5 text-xs font-medium text-primary-text">
                {category.name}
              </span>
            )}
            <h1 className="mt-3 font-[Be_Vietnam_Pro,Inter,sans-serif] text-3xl leading-tight font-bold text-foreground">
              {product.name}
            </h1>

            {/* WCAG 4.1.2 (M1): như ProductCard — sr-only thay aria-label
                trên <p> không tương tác. */}
            <p className="mt-3 flex items-center gap-1 text-sm text-muted-foreground">
              <span className="sr-only">
                Đánh giá {product.rating} trên 5 sao
              </span>
              <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="h-5 w-5 text-[#C68A4B]">
                <path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9L10 1.5z" />
              </svg>
              <span className="font-semibold text-foreground">{product.rating.toFixed(1)}</span>
              <span>/ 5</span>
            </p>

            <p className="mt-4 font-[Be_Vietnam_Pro,Inter,sans-serif] text-3xl font-bold text-primary-text">
              {formatPrice(product.price)}
            </p>

            <p className="mt-4 leading-relaxed text-muted-foreground">
              {product.description ?? 'Chưa có mô tả cho sản phẩm này.'}
            </p>

            <p className="mt-4 text-sm">
              Tình trạng:{' '}
              {outOfStock ? (
                <span className="font-medium text-destructive">Hết hàng</span>
              ) : product.quantity <= 5 ? (
                <span className="font-medium text-warning">
                  Sắp hết hàng — chỉ còn {product.quantity} sản phẩm
                </span>
              ) : (
                <span className="font-medium text-primary-text">
                  Còn hàng — {product.quantity} sản phẩm
                </span>
              )}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                Số lượng
                <span className="flex items-center rounded-xl border border-border bg-surface">
                  <button
                    type="button"
                    aria-label="Giảm số lượng"
                    disabled={quantity <= 1 || outOfStock}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="min-h-11 min-w-11 cursor-pointer px-3 text-lg disabled:cursor-not-allowed disabled:text-muted-foreground focus:outline-2 focus:outline-ring"
                  >
                    −
                  </button>
                  <span className="min-w-8 text-center" aria-live="polite">{quantity}</span>
                  <button
                    type="button"
                    aria-label="Tăng số lượng"
                    disabled={quantity >= maxQuantity || outOfStock}
                    onClick={() => setQuantity((q) => Math.min(maxQuantity, q + 1))}
                    className="min-h-11 min-w-11 cursor-pointer px-3 text-lg disabled:cursor-not-allowed disabled:text-muted-foreground focus:outline-2 focus:outline-ring"
                  >
                    +
                  </button>
                </span>
              </label>
            </div>

            {/* Hộp mua chính — id="buy-box" để thanh mua dính #221 biết khi
                nào nó đã cuộn khỏi màn hình thì hiện thanh. */}
            <div id="buy-box" className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => handleAddToCart()}
                disabled={outOfStock}
                className="min-h-11 flex-1 cursor-pointer rounded-xl bg-[#2D6A4F] px-5 py-3 font-medium text-white transition hover:bg-[#1B4332] focus:outline-2 focus:outline-offset-2 focus:outline-ring disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
              >
                {outOfStock ? 'Hết hàng' : added ? 'Đã thêm vào giỏ ✓' : 'Thêm vào giỏ'}
              </button>
              <button
                type="button"
                onClick={() => handleBuyNow()}
                disabled={outOfStock}
                className="min-h-11 flex-1 cursor-pointer rounded-full bg-[#C05621] px-5 py-3 font-medium text-white transition hover:bg-[#9C4221] focus:outline-2 focus:outline-offset-2 focus:outline-ring disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
              >
                Mua ngay
              </button>
            </div>
            {added && (
              <p className="mt-3 text-sm font-medium text-primary-text" role="status">
                Đã thêm {addedQty} × “{product.name}” vào giỏ hàng.
              </p>
            )}
          </div>
        </div>

        {/* Chi tiết mở rộng #288 + Đánh giá lọc theo sao #261 */}
        <div className="mt-14 space-y-14">
          <ProductDetails product={product} categoryName={category?.name} />
          <ReviewFilter product={product} />
        </div>

        {related.length > 0 && (
          <section className="mt-16" data-aos="fade">
            <h2 className="font-[Be_Vietnam_Pro,Inter,sans-serif] text-2xl font-bold text-foreground">
              Sản phẩm liên quan
            </h2>
            <p className="mt-2 text-muted-foreground">
              Cùng danh mục {category ? `“${category.name}”` : ''} — có thể bạn cũng thích.
            </p>
            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {related.map((p, i) => (
                <ProductCard key={p.id} product={p} index={i} />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Thanh mua dính #221 — hiện khi hộp mua chính đã cuộn khỏi màn hình */}
      <StickyBuyBar
        product={product}
        onAddToCart={(q) => handleAddToCart(q)}
        onBuyNow={(q) => handleBuyNow(q)}
      />

      {/* Xem ảnh lớn: bấm ảnh lớn để mở toàn màn hình, bấm nền / × / Esc để đóng */}
      {lightboxOpen && (
        <div
          ref={lightboxRef}
          role="dialog"
          aria-modal="true"
          aria-label={`Ảnh lớn: ${product.name}`}
          className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            ref={lightboxCloseRef}
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Đóng ảnh lớn"
            className="absolute top-4 right-4 grid h-11 w-11 cursor-pointer place-items-center rounded-full bg-white/15 text-2xl leading-none text-white transition hover:bg-white/25 focus:outline-2 focus:outline-white"
          >
            ×
          </button>
          <img
            src={resolveImage(product.image)}
            alt={product.name}
            className="max-h-[82svh] w-auto max-w-full rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          <p className="mt-4 max-w-full truncate text-sm font-medium text-white/85">
            {product.name}
          </p>
        </div>
      )}
    </main>
  )
}
