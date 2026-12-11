function SearchIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg> }
function BellIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" /></svg> }

function TopHeader({ pageTitle }) {
  return <header className="top-header"><div className="header-title-group"><span className="eyebrow">Operations workspace</span><h1>{pageTitle}</h1></div><div className="header-actions"><label className="search-field"><span className="sr-only">Search Argus</span><SearchIcon /><input type="search" placeholder="Search services, incidents..." /><kbd>⌘ K</kbd></label><button className="icon-button notification-button" type="button" aria-label="Notifications"><BellIcon /><span className="notification-dot" aria-hidden="true" /></button><div className="profile-area" aria-label="Signed in demo user"><div className="avatar" aria-hidden="true">AS</div><div className="profile-copy"><strong>Alex Smith</strong><span>Demo Engineer</span></div></div></div></header>
}

export default TopHeader
