import type { ReactNode } from "react";
import { AppHeader } from "./AppHeader";
import { AppFooter } from "./AppFooter";

type ProductShellProps = {
  children: ReactNode;
};

// Shell owns chrome only: header, the <main> landmark, footer. It does
// not impose a max-width/padding wrapper around children — pages own
// their own content composition (full-width sections, containers,
// whatever a given page needs). Renders as a Fragment on purpose: the
// root layout's <body> is already `flex flex-col`, so header/main/
// footer land as its direct flex children without an extra wrapping
// div, and `flex-1` on <main> correctly pushes the footer down.
export function ProductShell({ children }: ProductShellProps) {
  return (
    <>
      <AppHeader />
      <main className="flex-1">{children}</main>
      <AppFooter />
    </>
  );
}
