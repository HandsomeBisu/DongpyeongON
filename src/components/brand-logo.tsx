import Image from "next/image";
import Link from "next/link";

export function BrandLogo({ dark = false }: { dark?: boolean }) {
  return (
    <Link
      href="/"
      aria-label="DongpyeongON 홈"
      className={`relative inline-flex shrink-0 items-center rounded-xl ${dark ? "bg-white px-3 py-2" : ""}`}
    >
      <Image
        src="https://assets.dpsteam.kr/dpon/dpon.png"
        alt="DongpyeongON"
        width={196}
        height={48}
        preload
        className="h-8 w-auto object-contain sm:h-9"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -left-2 top-[calc(50%-1.2rem)] h-5 w-6 bg-[url('/winter/hat.svg')] bg-contain bg-no-repeat sm:top-[calc(50%-1.4rem)] sm:h-6 sm:w-7"
      />
    </Link>
  );
}
