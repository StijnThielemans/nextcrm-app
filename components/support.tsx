import React from "react";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { HelpCircle } from "lucide-react";
import Link from "next/link";
import { Button } from "./ui/button";
import { DiscordLogoIcon, GitHubLogoIcon } from "@radix-ui/react-icons";

const SupportComponent = () => {
  return (
    <Popover>
      <PopoverTrigger className="border rounded-md p-3">
        <HelpCircle className="cursor-pointer w-4 h-4" />
      </PopoverTrigger>
      <PopoverContent
        className="mt-3 flex w-[min(24rem,calc(100vw-1.5rem))] max-w-[calc(100vw-1.5rem)] flex-col space-y-2"
        align={"end"}
      >
        <div className="flex w-full justify-between items-center gap-2">
          <span className="text-sm">Need help? Join us on</span>
          <Button asChild variant={"secondary"}>
            <Link
              className="border rounded-md p-2"
              href={process.env.NEXT_PUBLIC_DISCORD_INVITE_URL || "#"}
              target="_blank"
            >
              <DiscordLogoIcon />
            </Link>
          </Button>
        </div>
        <div className="flex w-full justify-between items-center gap-2">
          <span className="text-sm "> Find a bug? Create an issue on</span>
          <Button asChild variant={"secondary"}>
            <Link
              className="border rounded-md p-2"
              href={process.env.NEXT_PUBLIC_GITHUB_ISSUES_URL || "#"}
              target="_blank"
            >
              <GitHubLogoIcon />
            </Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
};

export default SupportComponent;
