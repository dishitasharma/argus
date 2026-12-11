const items = [
  ['Overview', 'grid'], ['Services', 'server'], ['Deployments', 'rocket'],
  ['Incidents', 'alert'], ['Postmortems', 'document'], ['Settings', 'settings'],
]

function Icon({ name }) {
  const shapes = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    server: <><rect x="3" y="3" width="18" height="7" rx="2" /><rect x="3" y="14" width="18" height="7" rx="2" /><path d="M7 6.5h.01M7 17.5h.01M11 6.5h6M11 17.5h6" /></>,
    rocket: <><path d="M14.5 4.5c2.8-.9 4.7-.4 5.3.2.6.6 1.1 2.5.2 5.3l-6.7 6.7-5.5-5.5 6.7-6.7Z" /><path d="m8.2 15.8-3.7.7.7-3.7M12.5 8.5l3 3M6.5 17.5l-2 2" /><circle cx="16.5" cy="7.5" r="1.2" /></>,
    alert: <><path d="M12 3 2.8 20h18.4L12 3Z" /><path d="M12 9v4M12 17h.01" /></>,
    document: <><path d="M6 3h8l4 4v14H6V3Z" /><path d="M14 3v5h5M9 12h6M9 16h6" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a2 2 0 0 0 .4 2.2l.1.1-2.8 2.8-.1-.1a2 2 0 0 0-2.2-.4 2 2 0 0 0-1.2 1.8v.2h-3.2v-.2a2 2 0 0 0-1.2-1.8 2 2 0 0 0-2.2.4l-.1.1-2.8-2.8.1-.1A2 2 0 0 0 4.6 15a2 2 0 0 0-1.8-1.2h-.2v-3.6h.2A2 2 0 0 0 4.6 9a2 2 0 0 0-.4-2.2l-.1-.1 2.8-2.8.1.1a2 2 0 0 0 2.2.4 2 2 0 0 0 1.2-1.8v-.2h3.2v.2A2 2 0 0 0 14.8 4a2 2 0 0 0 2.2-.4l.1-.1 2.8 2.8-.1.1a2 2 0 0 0-.4 2.2 2 2 0 0 0 1.8 1.2h.2v3.6h-.2A2 2 0 0 0 19.4 15Z" /></>,
  }

  return <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shapes[name]}</svg>
}

function OrbitalEye() {
  return <svg className="brand-mark" viewBox="0 0 40 40" fill="none" aria-hidden="true"><path d="M20 8.5c7 0 12.5 5.5 15 11.5-2.5 6-8 11.5-15 11.5S7.5 26 5 20C7.5 14 13 8.5 20 8.5Z" stroke="currentColor" strokeWidth="1.6" /><circle cx="20" cy="20" r="5.5" stroke="currentColor" strokeWidth="1.6" /><circle cx="20" cy="20" r="2.2" fill="currentColor" /><path d="M6.5 12.5c3.8-3 8.2-4.5 13.5-4.5" stroke="var(--color-accent)" strokeWidth="1.6" strokeLinecap="round" /></svg>
}

function Sidebar({ activeSection, onNavigate }) {
  return <aside className="sidebar" aria-label="Primary navigation">
    <div className="sidebar-brand"><OrbitalEye /><div><span className="brand-name">Argus</span><span className="brand-tagline">See the state of every release.</span></div></div>
    <nav className="sidebar-nav" aria-label="Main menu"><span className="nav-label">Workspace</span>{items.map(([label, icon]) => <button className={`sidebar-nav-item ${activeSection === label ? 'is-active' : ''}`} key={label} type="button" aria-current={activeSection === label ? 'page' : undefined} onClick={() => onNavigate(label)}><Icon name={icon} /><span>{label}</span></button>)}</nav>
    <div className="sidebar-footer"><span className="environment-dot" aria-hidden="true" /><div><span className="footer-label">Workspace</span><span className="footer-value">Demo environment</span></div></div>
  </aside>
}

export default Sidebar
