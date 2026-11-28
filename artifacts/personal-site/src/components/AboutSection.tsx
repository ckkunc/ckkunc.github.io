import { contact } from "@/content";

export default function AboutSection() {
  return <section id="about" className="about-section" aria-labelledby="about-heading" tabIndex={-1}>
    <div className="about-copy">
      <h2 id="about-heading">About me</h2>
      <p>I’m Chris, a computer science student at <a href="https://www.unc.edu/" target="_blank" rel="noreferrer">UNC Chapel Hill</a>. I’m interested in AI, distributed systems, and understanding how things work.</p>
      <p>I like making things, following interesting questions, and leaving a little room for curiosity.</p>
      <nav className="pond-contact" aria-label="Get in touch">{contact.map(item => <a key={item.label} href={item.url} target={item.label === "Email" ? undefined : "_blank"} rel={item.label === "Email" ? undefined : "noreferrer"}>{item.label}</a>)}</nav>
    </div>
    <p className="sr-only">Small ivory and rust koi swim in a wide pond drawn with text characters. Reeds, stones, and lily pads mark the banks.</p>
  </section>;
}
