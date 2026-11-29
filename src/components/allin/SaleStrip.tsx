// The Black Friday line in the page heroes. Renders nothing outside the sale.
import { depositText, earlyAccessWaiting, saleOff, SALE_TERMS_URL } from "@/lib/black-friday";

const STRIP = "inline-block border-[3px] border-mm-black bg-mm-lime px-3 py-2 font-sticker text-[11px] tracking-[0.12em] text-mm-black";

export function SaleStrip({ slug, className = "" }: { slug?: string; className?: string }) {
  const off = saleOff(slug ?? "vietnam");
  if (earlyAccessWaiting()) return <p className={`${STRIP} ${className}`}>BLACK FRIDAY EARLY ACCESS OPENS THU 26 NOV, 12:00 BALI TIME</p>;
  if (off <= 0) return null;
  return (
    <p className={`${STRIP} ${className}`}>
      BLACK FRIDAY · {slug ? `$${off}` : "UP TO $200"} OFF + {depositText(slug)} DEPOSIT · ENDS SUN 29 NOV ·{" "}
      <a href={SALE_TERMS_URL} target="_blank" rel="noreferrer" className="underline underline-offset-2">T&amp;CS</a>
    </p>
  );
}

/** Height of the sale bar. The navbar adds a spacer this tall, and the sub-nav
 *  and anchor jumps add it to their offsets, so the bar never covers a page. */
export const SALE_BAR_PX = 36;

/** True while the sale is on for this visitor (everyone from 27 Nov, early-access links from 26 Nov). */
export function saleBarOn(): boolean {
  return saleOff("vietnam") > 0;
}

/** The pink bar across the top of every page during the sale (Lexie, 27 Nov
 *  2026: "a big top banner about the UP TO $200 OFF $0 DEPOSIT"). Same words as
 *  the strip. One line at every width, exactly SALE_BAR_PX tall. */
export function SaleBar() {
  return (
    <div className="flex h-9 items-center justify-center overflow-hidden whitespace-nowrap border-b-[3px] border-mm-black bg-mm-pink px-3 font-display text-[12px] tracking-[0.04em] text-mm-black sm:text-sm">
      <span>BLACK FRIDAY · UP TO $200 OFF + {depositText()} DEPOSIT</span>
      <span className="hidden lg:inline">&nbsp;· ENDS SUN 29 NOV, 23:59 BALI TIME ·&nbsp;</span>
      <a href={SALE_TERMS_URL} target="_blank" rel="noreferrer" className="hidden underline underline-offset-2 lg:inline">T&amp;CS</a>
    </div>
  );
}
