// Felles ramme for konsulentens sider: KI-chatten nede til høyre (PRD FR-27).
// Hver side sjekker tilgangen selv (krevKonsulentSide); her avgjøres bare om
// chatten skal vises.
import { ChatRamme } from "@/components/ChatRamme";
import { innloggetBruker } from "@/lib/tilgang";

export default async function KonsulentLayout({ children, params }: LayoutProps<"/konsulent/[id]">) {
  const { id } = await params;
  const bruker = await innloggetBruker();
  if (bruker?.id !== id) return children;
  return <ChatRamme konsulentId={id}>{children}</ChatRamme>;
}
