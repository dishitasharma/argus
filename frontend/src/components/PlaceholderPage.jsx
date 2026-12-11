import './PlaceholderPage.css'

const pageContent = {
  Services: {
    icon: 'server',
    eyebrow: 'Service registry',
    description: 'Catalog your services, owners, and operational health in one place.',
    emptyTitle: 'No services registered yet',
    emptyDescription: 'Registered services will appear here once your workspace is connected.',
  },
  Deployments: {
    icon: 'rocket',
    eyebrow: 'Release activity',
    description: 'Track every release from commit to production and keep delivery visible.',
    emptyTitle: 'No deployments to show',
    emptyDescription: 'Deployment history will appear here when release data is available.',
  },
  Incidents: {
    icon: 'alert',
    eyebrow: 'Response center',
    description: 'Coordinate incident response and keep the team aligned through resolution.',
    emptyTitle: 'No incidents recorded',
    emptyDescription: 'Active and resolved incidents will appear here when they are connected.',
  },
  Postmortems: {
    icon: 'document',
    eyebrow: 'Learning center',
    description: 'Turn operational events into durable learning and corrective action.',
    emptyTitle: 'No postmortems published',
    emptyDescription: 'Completed postmortems will appear here after an incident review.',
  },
  Settings: {
    icon: 'settings',
    eyebrow: 'Workspace preferences',
    description: 'Manage workspace preferences, access, and operational defaults.',
    emptyTitle: 'Settings are not configured',
    emptyDescription: 'Workspace settings will become available when configuration is connected.',
  },
}

function PlaceholderIcon({ name }) {
  const shapes = {
    server: <><rect x="3" y="3" width="18" height="7" rx="2" /><rect x="3" y="14" width="18" height="7" rx="2" /><path d="M7 6.5h.01M7 17.5h.01M11 6.5h6M11 17.5h6" /></>,
    rocket: <><path d="M14.5 4.5c2.8-.9 4.7-.4 5.3.2.6.6 1.1 2.5.2 5.3l-6.7 6.7-5.5-5.5 6.7-6.7Z" /><path d="m8.2 15.8-3.7.7.7-3.7M12.5 8.5l3 3M6.5 17.5l-2 2" /><circle cx="16.5" cy="7.5" r="1.2" /></>,
    alert: <><path d="M12 3 2.8 20h18.4L12 3Z" /><path d="M12 9v4M12 17h.01" /></>,
    document: <><path d="M6 3h8l4 4v14H6V3Z" /><path d="M14 3v5h5M9 12h6M9 16h6" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a2 2 0 0 0 .4 2.2l.1.1-2.8 2.8-.1-.1a2 2 0 0 0-2.2-.4 2 2 0 0 0-1.2 1.8v.2h-3.2v-.2a2 2 0 0 0-1.2-1.8 2 2 0 0 0-2.2.4l-.1.1-2.8-2.8.1-.1A2 2 0 0 0 4.6 15a2 2 0 0 0-1.8-1.2h-.2v-3.6h.2A2 2 0 0 0 4.6 9a2 2 0 0 0-.4-2.2l-.1-.1 2.8-2.8.1.1a2 2 0 0 0 2.2.4 2 2 0 0 0 1.2-1.8v-.2h3.2v.2A2 2 0 0 0 14.8 4a2 2 0 0 0 2.2-.4l.1-.1 2.8 2.8-.1.1a2 2 0 0 0-.4 2.2 2 2 0 0 0 1.8 1.2h.2v3.6h-.2A2 2 0 0 0 19.4 15Z" /></>,
  }

  return <svg className="placeholder-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shapes[name]}</svg>
}

function PlaceholderPage({ section }) {
  const content = pageContent[section] || pageContent.Services

  return <section className="placeholder-page" aria-labelledby="placeholder-title">
    <div className="placeholder-hero">
      <span className="placeholder-eyebrow">{content.eyebrow}</span>
      <h2 id="placeholder-title">{section}</h2>
      <p>{content.description}</p>
    </div>
    <div className="placeholder-empty-state">
      <div className="placeholder-icon-wrap"><PlaceholderIcon name={content.icon} /></div>
      <h3>{content.emptyTitle}</h3>
      <p>{content.emptyDescription}</p>
      <span className="placeholder-demo-note">This is a frontend placeholder. No live data is connected.</span>
    </div>
  </section>
}

export default PlaceholderPage
