"use client";

import * as React from "react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import Image from "next/image";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { NavMain } from "./nav-main";
import { NavUser } from "./nav-user";
import { buildSidebarNavItems } from "./sidebar-nav";
import { partnerNavItems } from "@/lib/partner-routes";
import { SeasonMark } from "@/components/season/SeasonMark";
import type { Season } from "@/lib/season/season";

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
  season: Season;
}

export function AppSidebar({
  dict,
  session,
  pluginNav,
  appName = "TILO",
  season,
  ...props
}: AppSidebarProps) {
  const { state, isMobile, setOpenMobile } = useSidebar();
  const isExpanded = isMobile || state === "expanded";

  const navItems = buildSidebarNavItems({
    dict,
    role: session?.user?.role,
    pluginNav,
  });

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
              "flex min-w-0 items-center",
              isExpanded ? "flex-1 gap-2" : "flex-col gap-1",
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
            <SeasonMark season={season} showGreeting={isExpanded} />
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
        <NavUser user={userData} />
      </SidebarFooter>

      {/* Rail for toggling sidebar on desktop */}
      <SidebarRail />
    </Sidebar>
  );
}
