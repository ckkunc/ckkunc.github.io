import { useLayoutEffect } from "react";
import ObservatoryScene from "@/components/ObservatoryScene";

export default function Home() {
  useLayoutEffect(() => {
    if (window.location.hash === "#about") {
      document.getElementById("about")?.scrollIntoView({ behavior: "instant" });
    }
  }, []);

  return <main className="personal-site" id="top"><ObservatoryScene /></main>;
}
