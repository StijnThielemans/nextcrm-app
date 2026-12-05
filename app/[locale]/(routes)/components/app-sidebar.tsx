"use client";

import * as React from "react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Puzzle, Sandwich, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { NavMain } from "./nav-main";
import { NavUser } from "./nav-user";
import getCrmMenuItem from "./menu-items/Crm";
import getProjectleidingMenuItem from "./menu-items/Projectleiding";
import getPlanningMenuItem from "./menu-items/Planning";
import getUrenMenuItem from "./menu-items/Uren";
import getDienstNaVerkoopMenuItem from "./menu-items/DienstNaVerkoop";
import getFacturatieMenuItem from "./menu-items/Facturatie";
import getEmailsMenuItem from "./menu-items/Emails";
import getDocumentsMenuItem from "./menu-items/Documents";
import getAdministrationMenuItem from "./menu-items/Administration";
import { partnerNavItems } from "@/lib/partner-routes";

/**
 * AppSidebar Component - Task Groups 1.2, 2.2-2.7, 3.1, 5.3, 5.4
 *
 * Core sidebar component for NextCRM application layout.
 * Implements shadcn/ui sidebar pattern with:
 * - TILO wordmark in the sidebar header
 * - Build version display in footer (when expanded)
 * - Navigation with the Verkoop group and the other module items
 * - Nav-user section in footer for user profile and actions
 *
 * Phase 2 Updates:
 * - The sales dashboard lives under Verkoop, not as its own top-level item
 * - Task 2.3: Added CRM module navigation (collapsible group with module filtering)
 * - Task 2.4: Added Projects module navigation (simple item with module filtering)
 * - Task 2.5: Added Emails module navigation (simple item with module filtering)
 * - Task 2.6: Added remaining module navigation items (Employees, Reports, Documents, Databox)
 * - Task 2.7: Added Administration menu with role-based visibility (role === "admin")
 * - NavMain component renders all enabled module navigation items
 * - Module filtering ensures only enabled modules appear in navigation
 * - Role-based visibility: Administration only shows for admin users
 *
 * Phase 3 Updates:
 * - Task 3.1: Added NavUser component in SidebarFooter
 * - NavUser displays user avatar, name, email
 * - NavUser provides dropdown with user actions (Profile, Settings, Logout)
 * - NavUser adapts to collapsed/expanded sidebar states
 * - Build version moved above NavUser in footer
 *
 * Phase 5 Updates (Design Consistency):
 * - Task 5.4: Changed build version text-gray-500 to text-muted-foreground for theme support
 *
 * @param modules - Array of enabled modules from system_Modules_Enabled table
 * @param dict - Localization dictionary for navigation labels
 * @param build - Build number for version display
 * @param session - User session data for role-based navigation and user profile
 */

interface User {
  id: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
  role?: string | null;
  userStatus?: string;
  userLanguage?: string;
  lastLoginAt?: Date;
}

interface Session {
  user: User;
}

interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  dict: any;
  session: Session;
  pluginNav?: { title: string; url: string }[];
  appName?: string;
}

export function AppSidebar({
  dict,
  session,
  pluginNav,
  appName = "TILO",
  ...props
}: AppSidebarProps) {
  const { state, isMobile, setOpenMobile } = useSidebar();
  const isExpanded = isMobile || state === "expanded";
  const pathname = usePathname();
  const barePath = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, "") || "/";
  const broodjesActive = barePath === "/broodjes" || barePath.startsWith("/broodjes/");

  const navItems = [
    getCrmMenuItem({ localizations: dict.crm, role: session?.user?.role ?? undefined }),
    getProjectleidingMenuItem(dict.projectleiding),
    getPlanningMenuItem(dict.planning),
    getUrenMenuItem(dict.hours),
    getDienstNaVerkoopMenuItem(dict.service),
    getFacturatieMenuItem({
      title: dict.billing?.title,
      screens: dict.billing,
    }),
    getEmailsMenuItem({ title: dict?.emails || "E-mails" }),
    getDocumentsMenuItem({ title: dict?.documents || "Documenten" }),
  ];

  if (pluginNav?.length) {
    navItems.push({ title: dict?.plugins || "Plugins", icon: Puzzle, items: pluginNav });
  }

  // Administration: admin users only
  if (session?.user?.role === "admin") {
    navItems.push(
      getAdministrationMenuItem({ title: dict?.settings || "Administration" }),
    );
  }

  // Prepare user data for NavUser component
  const userData = {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    avatar: session.user.image,
  };

  return (
    <Sidebar collapsible="icon" {...props}>
      {/* Header with Logo and Branding */}
      <SidebarHeader className="border-b border-sidebar-border">
        <div
          className={cn(
            "flex items-center gap-1 py-2",
            isExpanded ? "px-1" : "justify-center",
          )}
        >
          <div
            className={cn(
              "flex items-center justify-center overflow-hidden rounded-lg bg-white ring-1 ring-black/[0.06]",
              isExpanded ? "h-12 min-w-0 flex-1 px-2" : "size-9",
            )}
          >
            <Image
              src="/images/tilo-logo.png"
              alt={appName}
              width={1024}
              height={341}
              priority
              className={cn(
                "max-w-none object-left",
                isExpanded ? "h-7 w-auto" : "h-8 w-8 object-cover",
              )}
            />
          </div>
          {isMobile ? (
            <button
              type="button"
              className="grid size-11 shrink-0 place-items-center rounded-md text-sidebar-foreground"
              aria-label="Sluit menu"
              onClick={() => setOpenMobile(false)}
            >
              <X className="size-5" />
            </button>
          ) : null}
        </div>
      </SidebarHeader>

      {/* Main Content - Navigation */}
      <SidebarContent>
        {/* NavMain component with all enabled module navigation items */}
        <NavMain
          items={session?.user?.role === "partner" ? partnerNavItems(navItems) : navItems}
          dict={dict}
        />
      </SidebarContent>

      {/* Footer with NavUser and Build Version */}
      <SidebarFooter>
        {session?.user?.role === "partner" ? null : (
          <>
            <SidebarSeparator />
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild tooltip="Broodjes" isActive={broodjesActive}>
                  <Link href="/broodjes">
                    <Sandwich />
                    <span>Broodjes</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </>
        )}
        {/* Task 3.1: NavUser component with user profile and actions */}
        <NavUser user={userData} />
      </SidebarFooter>

      {/* Rail for toggling sidebar on desktop */}
      <SidebarRail />
    </Sidebar>
  );
}
