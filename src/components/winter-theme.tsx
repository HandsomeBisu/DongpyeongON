"use client";

import { Snowflake } from "lucide-react";
import { createContext, useContext, useState } from "react";

const SnowContext = createContext({ snowing: true, toggle: () => {} });

export function WinterTheme({ children }: { children: React.ReactNode }) {
  const [snowing, setSnowing] = useState(true);
  const toggle = () => setSnowing((active) => !active);

  return (
    <SnowContext.Provider value={{ snowing, toggle }}>
      <div className={snowing ? undefined : "snow-off"}>
        <div aria-hidden="true" className="winter-sky snowfall" />
        {children}
      </div>
    </SnowContext.Provider>
  );
}

export function SnowToggle() {
  const { snowing, toggle } = useContext(SnowContext);
  return (
    <button
      type="button"
      aria-label="눈 내리기"
      aria-pressed={snowing}
      title={snowing ? "눈 내리기 끄기" : "눈 내리기 켜기"}
      onClick={toggle}
      className="grid size-9 shrink-0 place-items-center rounded-full opacity-60 hover:opacity-100 aria-pressed:bg-[#d7f3ef] aria-pressed:text-[#076555] aria-pressed:opacity-100"
    >
      <Snowflake size={19} />
    </button>
  );
}
