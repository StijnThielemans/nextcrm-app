"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { type LucideIcon } from "lucide-react"
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar"

/**
 * NavMain Component - Task Groups 2.1, 5.3
 *
 * Primary navigation component for the sidebar.
 * Features:
 * - Renders navigation items with icons and labels
 * - Module groups stay open. Their submenus cannot be collapsed shut.
 * - Active state detection using usePathname()
 * - Supports nested navigation items
 *
 * @param items - Array of navigation items (can be simple or grouped)
 * @param dict - Localization dictionary for labels
 */

export interface NavItem {
  title: string
  url?: string
  icon?: LucideIcon
  isActive?: boolean
  items?: NavSubItem[]
}

export interface NavSubItem {
  title: string
  url: string
  isActive?: boolean
  exact?: boolean
}

interface NavMainProps {
  items: NavItem[]
  dict?: any
}

export function NavMain({ items, dict }: NavMainProps) {
  const pathname = usePathname()
  const { isMobile, setOpenMobile } = useSidebar()
  const closeMobileMenu = () => {
    if (isMobile) setOpenMobile(false)
  }

  // Helper function to check if a route is active
  const isRouteActive = (url: string, exact?: boolean): boolean => {
    // Browser paths include the locale (/en/crm/...). Menu urls do not.
    const bare = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, "") || "/"
    if (url === "/" || url === "") {
      return bare === "/"
    }
    if (exact) {
      return bare === url
    }
    return bare.startsWith(url)
  }

  // Helper to check if any sub-item is active
  const hasActiveChild = (subItems?: NavSubItem[]): boolean => {
    if (!subItems) return false
    return subItems.some((item) => isRouteActive(item.url))
  }

  return (
    <SidebarGroup>
      <SidebarGroupLabel>{dict?.navigation || "Navigation"}</SidebarGroupLabel>
      <SidebarMenu>
        {items.map((item) => {
          // Groups stay open. The label is not a control, so it cannot fold the submenu shut.
          if (item.items && item.items.length > 0) {
            const hasActive = hasActiveChild(item.items)

            return (
              <SidebarMenuItem key={item.title} data-nav-group="open">
                <SidebarMenuButton
                  asChild
                  tooltip={item.title}
                  isActive={hasActive}
                >
                  <div>
                    {item.icon && <item.icon />}
                    <span>{item.title}</span>
                  </div>
                </SidebarMenuButton>
                <SidebarMenuSub>
                  {item.items.map((subItem) => {
                    const isActive = isRouteActive(subItem.url, subItem.exact)
                    return (
                      <SidebarMenuSubItem key={subItem.url}>
                        <SidebarMenuSubButton
                          asChild
                          isActive={isActive}
                        >
                          <Link href={subItem.url} onClick={closeMobileMenu}>
                            <span>{subItem.title}</span>
                          </Link>
                        </SidebarMenuSubButton>
                      </SidebarMenuSubItem>
                    )
                  })}
                </SidebarMenuSub>
              </SidebarMenuItem>
            )
          }

          // Simple navigation item (no sub-items)
          if (!item.url) return null
          const isActive = isRouteActive(item.url)
          return (
            <SidebarMenuItem key={item.title}>
              <SidebarMenuButton
                asChild
                tooltip={item.title}
                isActive={isActive}
              >
                <Link href={item.url} onClick={closeMobileMenu}>
                  {item.icon && <item.icon />}
                  <span>{item.title}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )
        })}
      </SidebarMenu>
    </SidebarGroup>
  )
}
