import useInView from "../hooks/useInView.js";

// one hover-to-expand column inside the panels row (About, Skills, ...)
export default function Panel({ name, desc, children }) {
  const [ref, inView] = useInView({ once: true });
  return (
    <div ref={ref} className={`panel ${name} ${inView ? "visible" : ""}`}>
      <div className="panel-overlay" />
      <div className="panel-title">{name.toUpperCase()}</div>
      <div className="panel-content">
        <p className="panel-desc">{desc}</p>
        {children}
      </div>
    </div>
  );
}
