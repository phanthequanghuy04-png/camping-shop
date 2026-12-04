/**
 * WCAG 2.4.3 (M4) — focus trap tối thiểu cho dialog, dùng chung cho ngăn
 * giỏ (CartDrawer), lightbox ảnh (ProductDetailPage), sheet mua nhanh
 * (StickyBuyBar) và khung hỗ trợ (BackToTop). Không cài thêm thư viện.
 */

/** Các phần tử focusable đang hiển thị bên trong container. */
export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = container.querySelectorAll<HTMLElement>(
    'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
  )
  return [...candidates].filter((el) => el.getClientRects().length > 0)
}

/** Kiểu tối thiểu của sự kiện phím — khớp cả KeyboardEvent DOM lẫn
 *  React.KeyboardEvent nên dùng được trong cả addEventListener lẫn
 *  onKeyDown của React. */
export interface TabKeyEvent {
  key: string
  shiftKey: boolean
  preventDefault: () => void
}

/**
 * Bẫy phím Tab trong dialog: Tab ở phần tử cuối thì quay về đầu,
 * Shift+Tab ở phần tử đầu thì nhảy xuống cuối; focus đang ngoài dialog
 * thì kéo vào phần tử đầu/cuối. Gọi trong handler keydown khi dialog
 * đang mở; các phím khác được bỏ qua.
 */
export function trapTabKey(
  event: TabKeyEvent,
  container: HTMLElement | null,
): void {
  if (event.key !== 'Tab' || !container) return
  const items = getFocusableElements(container)
  if (items.length === 0) {
    event.preventDefault()
    return
  }
  const first = items[0]
  const last = items[items.length - 1]
  const active = document.activeElement as HTMLElement | null
  if (event.shiftKey) {
    if (active === first || !active || !container.contains(active)) {
      event.preventDefault()
      last.focus()
    }
  } else if (active === last || !active || !container.contains(active)) {
    event.preventDefault()
    first.focus()
  }
}
