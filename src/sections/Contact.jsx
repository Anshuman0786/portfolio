import Panel from "../components/Panel.jsx";
import "./Contact.css";

const LINKS = [
  { icon: "✉", label: "anshumannigam40@gmail.com", href: "mailto:anshumannigam40@gmail.com" },
  { icon: "⌥", label: "GitHub", href: "https://github.com/Anshuman0786" },
  { icon: "in", label: "LinkedIn", href: "https://www.linkedin.com/in/anshuman-nigam-a857562b4/" },
  { icon: "𝕏", label: "Twitter / X", href: "https://twitter.com/yourusername" },
];

export default function Contact() {
  return (
    <Panel name="contact" desc="Let's build something cinematic, futuristic, and unforgettable together.">
      <div className="contact-links">
        {LINKS.map((l) => (
          <a className="clink" key={l.label} href={l.href} target={l.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
            <span className="clink-icon">{l.icon}</span>
            {l.label}
          </a>
        ))}
      </div>
    </Panel>
  );
}
