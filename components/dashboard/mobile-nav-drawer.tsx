"use client"

import { useCallback, useEffect, useId, useRef, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Menu, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DASHBOARD_NAV_ITEMS } from "@/components/dashboard/sidebar"
import { cn } from "@/lib/utils"

interface MobileNavDrawerProps {
  livePoints?: number
}

/**
 * Mobile dashboard navigation drawer implemented with a modal `<dialog>` and
 * horizontal CSS scroll-snap so users can swipe, tap outside, or press Escape to dismiss.
 */
export function MobileNavDrawer({ livePoints = 0 }: MobileNavDrawerProps) {
  const rawId = useId()
  const drawerId = `mobile-nav-${rawId.replace(/:/g, "")}`
  const pathname = usePathname()

  const dialogRef = useRef<HTMLDialogElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLElement>(null)

  const [isOpen, setIsOpen] = useState(false)

  const openDrawer = useCallback(async () => {
    const drawer = dialogRef.current
    const scroller = scrollerRef.current
    if (!drawer || !scroller || drawer.open) return

    drawer.showModal()

    if (typeof CSS !== "undefined" && !CSS.supports("scroll-initial-target", "nearest")) {
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: "instant" })
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      })
    }

    scroller.scrollTo({ left: 0, behavior: "auto" })
  }, [])

  const closeDrawer = useCallback(() => {
    const drawer = dialogRef.current
    const scroller = scrollerRef.current
    if (!drawer || !scroller || !drawer.open) return

    scroller.scrollTo({ left: scroller.offsetWidth, behavior: "auto" })
  }, [])

  useEffect(() => {
    const drawer = dialogRef.current
    const scroller = scrollerRef.current
    const sheet = sheetRef.current
    if (!drawer || !scroller || !sheet) return

    const visibleThreshold = 1 / Math.max(window.innerWidth, 1)
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1)
        if (!entry) return
        if (entry.intersectionRatio < visibleThreshold) {
          if (drawer.open) {
            drawer.close()
          }
          setIsOpen(false)
        } else if (entry.intersectionRatio === 1) {
          setIsOpen(true)
        }
      },
      { root: drawer, threshold: [visibleThreshold, 1] },
    )
    observer.observe(sheet)

    const supportsScrollTimeline =
      typeof CSS !== "undefined" && CSS.supports("animation-timeline: scroll()")

    const handleScroll = () => {
      const sheetWidth = Math.max(sheet.offsetWidth, 1)
      const ratio = Math.max(0, Math.min(1, 1 - scroller.scrollLeft / sheetWidth))
      drawer.style.setProperty("--drawer-backdrop", String(ratio))
    }

    if (!supportsScrollTimeline) {
      scroller.addEventListener("scroll", handleScroll, { passive: true })
    }

    const handleBackdropClick = (event: MouseEvent) => {
      if (!sheet.contains(event.target as Node)) {
        closeDrawer()
      }
    }

    const handleCancel = (event: Event) => {
      if (event.cancelable) {
        event.preventDefault()
        closeDrawer()
      } else {
        setIsOpen(false)
      }
    }

    const handleClose = () => {
      setIsOpen(false)
    }

    drawer.addEventListener("click", handleBackdropClick)
    drawer.addEventListener("cancel", handleCancel)
    drawer.addEventListener("close", handleClose)

    const desktopMedia = window.matchMedia("(min-width: 1024px)")
    const handleDesktopChange = (event: MediaQueryListEvent) => {
      if (event.matches && drawer.open) {
        drawer.close()
        setIsOpen(false)
      }
    }
    desktopMedia.addEventListener("change", handleDesktopChange)

    return () => {
      observer.disconnect()
      if (!supportsScrollTimeline) {
        scroller.removeEventListener("scroll", handleScroll)
      }
      drawer.removeEventListener("click", handleBackdropClick)
      drawer.removeEventListener("cancel", handleCancel)
      drawer.removeEventListener("close", handleClose)
      desktopMedia.removeEventListener("change", handleDesktopChange)
    }
  }, [closeDrawer])

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="lg:hidden shrink-0"
        aria-label="Open navigation menu"
        aria-expanded={isOpen}
        aria-controls={drawerId}
        onClick={openDrawer}
      >
        <Menu className="h-5 w-5 text-gray-700" aria-hidden="true" />
      </Button>

      <dialog
        ref={dialogRef}
        id={drawerId}
        className="vc-drawer"
        aria-label="Dashboard navigation"
      >
        <div ref={scrollerRef} className="vc-drawer-scroller">
          <nav
            ref={sheetRef}
            className="vc-drawer-sheet bg-white border-r border-gray-200 shadow-xl"
            aria-label="Dashboard"
          >
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-gray-200 px-4">
              <Link
                href="/"
                className="flex items-center gap-2"
                onClick={closeDrawer}
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
                  <span className="text-lg font-bold text-white">VC</span>
                </div>
                <span className="text-base font-semibold text-gray-900">
                  Volunteer Crux
                </span>
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close navigation menu"
                autoFocus
                onClick={closeDrawer}
              >
                <X className="h-5 w-5 text-gray-600" aria-hidden="true" />
              </Button>
            </div>

            {livePoints > 0 && (
              <div className="mx-3 mt-4 flex items-center justify-center rounded-full border border-yellow-200 bg-yellow-50 px-3 py-1.5 text-sm font-medium text-yellow-700">
                🏆 {livePoints} pts
              </div>
            )}

            <ul className="flex-1 space-y-1 px-3 py-4">
              {DASHBOARD_NAV_ITEMS.map((item) => {
                const isActive = pathname === item.href
                return (
                  <li key={item.name}>
                    <Link
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      onClick={closeDrawer}
                      className={cn(
                        "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                        isActive
                          ? "border-l-2 border-primary bg-primary/10 font-semibold text-primary"
                          : "text-gray-700 hover:bg-gray-100 hover:text-gray-900",
                      )}
                    >
                      <item.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <span>{item.name}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </nav>
        </div>
      </dialog>
    </>
  )
}
